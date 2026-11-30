import { XMLParser } from 'fast-xml-parser';
import { bodsGet, bboxParam } from './request.js';

const parser = new XMLParser({
  removeNSPrefix: true,
  ignoreAttributes: true,
  parseTagValue: false, // keep LineRefs like "075" or "A1" as strings
  isArray: (name) => name === 'VehicleActivity',
});

/** Fetch every vehicle BODS currently has inside the bounding box (SIRI-VM XML). */
export async function fetchSiriVm(bbox, apiKey, extraParams = {}) {
  const { body, url } = await bodsGet(
    'datafeed',
    { boundingBox: bboxParam(bbox, 'minLon,minLat,maxLon,maxLat'), ...extraParams },
    apiKey,
  );
  return { raw: body, url, ...parseSiriVm(body) };
}

export function parseSiriVm(buf) {
  if (buf[0] === 0x50 && buf[1] === 0x4b) throw new Error('SIRI-VM response is a zip, expected XML');
  const text = buf.toString('utf8');
  const delivery = parser.parse(text)?.Siri?.ServiceDelivery;
  if (!delivery) throw new Error(`Response is not a SIRI ServiceDelivery: ${text.slice(0, 200)}`);
  const activities = delivery.VehicleMonitoringDelivery?.VehicleActivity ?? [];
  return { responseTimestamp: delivery.ResponseTimestamp, vehicles: activities.map(toVehicle) };
}

const tidyName = (s) => (typeof s === 'string' ? s.replaceAll('_', ' ') : s);
const num = (v) => (v == null || v === '' ? null : Number(v));

function toVehicle(activity) {
  const j = activity.MonitoredVehicleJourney ?? {};
  const ticketMachine = activity.Extensions?.VehicleJourney?.Operational?.TicketMachine ?? {};
  return {
    recordedAt: activity.RecordedAtTime,
    vehicleRef: j.VehicleRef,
    operatorRef: j.OperatorRef,
    lineRef: j.LineRef,
    publishedLineName: j.PublishedLineName,
    directionRef: j.DirectionRef,
    originRef: j.OriginRef,
    originName: tidyName(j.OriginName),
    destinationRef: j.DestinationRef,
    destinationName: tidyName(j.DestinationName),
    originAimedDepartureTime: j.OriginAimedDepartureTime,
    datedVehicleJourneyRef: j.FramedVehicleJourneyRef?.DatedVehicleJourneyRef,
    vehicleJourneyRef: j.VehicleJourneyRef,
    blockRef: j.BlockRef,
    ticketMachineServiceCode: ticketMachine.TicketMachineServiceCode,
    journeyCode: ticketMachine.JourneyCode,
    lat: num(j.VehicleLocation?.Latitude),
    lon: num(j.VehicleLocation?.Longitude),
    bearing: num(j.Bearing),
  };
}
