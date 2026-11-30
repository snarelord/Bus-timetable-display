import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import { bodsGet, bboxParam } from './request.js';

const { FeedMessage } = GtfsRealtimeBindings.transit_realtime;

// Fetch vehicle positions inside the bounding box (GTFS-RT protobuf)
export async function fetchGtfsRt(bbox, apiKey, { bboxOrder, ...extraParams } = {}) {
  const { body, url } = await bodsGet(
    'gtfsrtdatafeed',
    { boundingBox: bboxParam(bbox, bboxOrder), ...extraParams },
    apiKey,
  );
  return { raw: body, url, ...parseGtfsRt(body) };
}

export function parseGtfsRt(buf) {
  let feed;
  try {
    feed = FeedMessage.decode(buf);
  } catch (err) {
    throw new Error(`Not a GTFS-RT protobuf (${err.message}): ${buf.toString('utf8', 0, 200)}`);
  }
  const obj = FeedMessage.toObject(feed, { longs: Number, enums: String });
  const vehicles = (obj.entity ?? [])
    .filter((e) => e.vehicle)
    .map(({ id, vehicle: v }) => ({
      entityId: id,
      vehicleId: v.vehicle?.id,
      vehicleLabel: v.vehicle?.label,
      tripId: v.trip?.tripId,
      routeId: v.trip?.routeId,
      directionId: v.trip?.directionId,
      startDate: v.trip?.startDate,
      startTime: v.trip?.startTime,
      lat: v.position?.latitude,
      lon: v.position?.longitude,
      bearing: v.position?.bearing ?? null,
      timestamp: v.timestamp,
    }));
  return { headerTimestamp: obj.header?.timestamp, vehicles };
}
