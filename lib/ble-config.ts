/**
 * Web Bluetooth only exposes services whose UUIDs are listed in `optionalServices`
 * on `requestDevice` (union with filters).
 *
 * NimBLE’s `BLE_UUID128_DECLARE` byte order matches the **reversed** canonical
 * strings below for this project (see `ble_uuid_to_str` on the ESP32). A second
 * ordering is kept as fallback for other stacks.
 *
 * Service-only `requestDevice` filters require the UUID in advertising; with
 * `acceptAllDevices: true` you pick `OBD2_Scanner` by name.
 */
export const optionalServiceUuids: string[] = [
  "4b9131c3-c9c5-cc8f-9e45-b51f01c2af4f",
  "4fafc201-1fb5-459e-8fcc-c5c9c331914b",
];

/** NOTIFY + READ characteristic (`current_telemetry` / notifications). */
export const telemetryCharacteristicUuids: string[] = [
  "beb5483e-36e1-4688-b7f5-ea07361b26a8",
  "a8261b36-07ea-f5b7-8846-e1363e48b5be",
];

/**
 * true = full device list (your firmware does not put the service UUID in the
 * advertisement yet). false = only devices that advertise `optionalServiceUuids[0]`.
 */
export const acceptAllDevices = true;
