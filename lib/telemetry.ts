/**
 * Mirrors `TelemetryPacket_t` from firmware (packed, little-endian):
 * uint16_t rpm; uint8_t speed (km/h); int8_t coolant_temp; int8_t oil_temp; uint32_t timestamp;
 * Total size: 9 bytes.
 */
export type TelemetryPacket = {
  rpm: number;
  speedKmh: number;
  coolantTempC: number;
  oilTempC: number;
  timestampMs: number;
};

const PACKET_BYTE_LENGTH = 9;

export function parseTelemetryPacket(bytes: Uint8Array): TelemetryPacket {
  if (bytes.byteLength < PACKET_BYTE_LENGTH) {
    throw new Error(
      `Expected at least ${PACKET_BYTE_LENGTH} bytes, got ${bytes.byteLength}`,
    );
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    rpm: view.getUint16(0, true),
    speedKmh: view.getUint8(2),
    coolantTempC: view.getInt8(3),
    oilTempC: view.getInt8(4),
    timestampMs: view.getUint32(5, true),
  };
}
