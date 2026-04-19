/** List primary service UUIDs the page is allowed to see (for error messages). */
export async function listPrimaryServiceUuids(
  server: BluetoothRemoteGATTServer,
): Promise<string> {
  try {
    const services = await server.getPrimaryServices();
    if (services.length === 0) {
      return "(none — check optionalServices in requestDevice matches firmware)";
    }
    return services.map((s) => s.uuid).join("\n");
  } catch (e) {
    return `(could not enumerate: ${e instanceof Error ? e.message : String(e)})`;
  }
}
