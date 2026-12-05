interface EbmlElement {
  id: number;
  dataStart: number;
  dataEnd: number;
}

function readEbmlVint(
  buffer: Buffer,
  offset: number,
  isIdentifier: boolean,
): { length: number; value: number; unknownSize: boolean } | undefined {
  if (offset >= buffer.length) return undefined;
  const firstByte = buffer[offset];
  let marker = 0x80;
  let length = 1;
  while (length <= 8 && (firstByte & marker) === 0) {
    marker >>= 1;
    length += 1;
  }
  if (length > 8 || offset + length > buffer.length) return undefined;

  let value = isIdentifier ? firstByte : firstByte & (marker - 1);
  for (let index = 1; index < length; index += 1) {
    value = value * 256 + buffer[offset + index];
  }

  const unknownSize =
    !isIdentifier && value === 2 ** (7 * length) - 1;
  return { length, value, unknownSize };
}

function findEbmlElement(
  buffer: Buffer,
  start: number,
  end: number,
  targetId: number,
): EbmlElement | undefined {
  let offset = start;
  while (offset < end) {
    const id = readEbmlVint(buffer, offset, true);
    if (!id) return undefined;
    const size = readEbmlVint(buffer, offset + id.length, false);
    if (!size) return undefined;

    const dataStart = offset + id.length + size.length;
    const dataEnd = size.unknownSize ? end : dataStart + size.value;
    if (dataEnd > end || dataEnd < dataStart) return undefined;
    if (id.value === targetId) return { id: id.value, dataStart, dataEnd };
    if (size.unknownSize) return undefined;
    offset = dataEnd;
  }
  return undefined;
}

function readUnsignedInteger(buffer: Buffer, start: number, end: number): number {
  if (end <= start || end - start > 8) return Number.NaN;
  let value = 0n;
  for (let index = start; index < end; index += 1) {
    value = (value << 8n) | BigInt(buffer[index]);
  }
  return Number(value);
}

function getWebmDurationSeconds(buffer: Buffer): number | undefined {
  const segment = findEbmlElement(buffer, 0, buffer.length, 0x18538067);
  if (!segment) return undefined;
  const info = findEbmlElement(
    buffer,
    segment.dataStart,
    segment.dataEnd,
    0x1549a966,
  );
  if (!info) return undefined;

  const timecodeScale = findEbmlElement(
    buffer,
    info.dataStart,
    info.dataEnd,
    0x2ad7b1,
  );
  const duration = findEbmlElement(
    buffer,
    info.dataStart,
    info.dataEnd,
    0x4489,
  );
  if (!duration) return undefined;

  const scale = timecodeScale
    ? readUnsignedInteger(buffer, timecodeScale.dataStart, timecodeScale.dataEnd)
    : 1_000_000;
  const byteLength = duration.dataEnd - duration.dataStart;
  const durationInTimecodes =
    byteLength === 4
      ? buffer.readFloatBE(duration.dataStart)
      : byteLength === 8
        ? buffer.readDoubleBE(duration.dataStart)
        : Number.NaN;
  const seconds = (durationInTimecodes * scale) / 1_000_000_000;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

function getMp4DurationSeconds(buffer: Buffer): number | undefined {
  let offset = 0;
  while (offset + 8 <= buffer.length) {
    const size32 = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    if (size32 === 1 && offset + 16 > buffer.length) return undefined;
    const headerSize = size32 === 1 ? 16 : 8;
    const boxSize =
      size32 === 1
        ? Number(buffer.readBigUInt64BE(offset + 8))
        : size32 === 0
          ? buffer.length - offset
          : size32;
    if (
      boxSize < headerSize ||
      !Number.isSafeInteger(boxSize) ||
      offset + boxSize > buffer.length
    ) {
      return undefined;
    }

    if (type === 'moov') {
      let childOffset = offset + headerSize;
      const moovEnd = offset + boxSize;
      while (childOffset + 8 <= moovEnd) {
        const childSize = buffer.readUInt32BE(childOffset);
        const childType = buffer.toString(
          'ascii',
          childOffset + 4,
          childOffset + 8,
        );
        if (childSize === 1 && childOffset + 16 > moovEnd) {
          return undefined;
        }
        const childHeaderSize = childSize === 1 ? 16 : 8;
        const childBoxSize =
          childSize === 1
            ? Number(buffer.readBigUInt64BE(childOffset + 8))
            : childSize === 0
              ? moovEnd - childOffset
              : childSize;
        if (
          childBoxSize < childHeaderSize ||
          childOffset + childBoxSize > moovEnd
        ) {
          return undefined;
        }

        if (childType === 'mvhd') {
          const dataOffset = childOffset + childHeaderSize;
          const version = buffer[dataOffset];
          const timescaleOffset = dataOffset + (version === 1 ? 20 : 12);
          const durationOffset = timescaleOffset + 4;
          const minimumSize = version === 1 ? 32 : 20;
          if (
            (version !== 0 && version !== 1) ||
            childBoxSize - childHeaderSize < minimumSize
          ) {
            return undefined;
          }

          const timescale = buffer.readUInt32BE(timescaleOffset);
          const duration =
            version === 1
              ? Number(buffer.readBigUInt64BE(durationOffset))
              : buffer.readUInt32BE(durationOffset);
          const seconds = duration / timescale;
          return timescale > 0 && Number.isFinite(seconds) && seconds > 0
            ? seconds
            : undefined;
        }
        childOffset += childBoxSize;
      }
      return undefined;
    }

    offset += boxSize;
  }
  return undefined;
}

export function getVideoDurationSeconds(
  buffer: Buffer,
  mimeType: string,
): number | undefined {
  if (mimeType === 'video/webm') return getWebmDurationSeconds(buffer);
  if (mimeType === 'video/mp4' || mimeType === 'video/quicktime') {
    return getMp4DurationSeconds(buffer);
  }
  return undefined;
}
