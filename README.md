# Bus-timetable-display

## Proxy (Node 24+)

```sh
npm install
cp .env.example .env     # add your BODS_API_KEY (free, data.bus-data.dft.gov.uk)
npm run dump             # snapshot buses in the box: LineRef ↔ PublishedLineName ↔ GTFS route_id/trip_id
npm run dump -- --from data/dumps/<time>   # re-print a saved snapshot offline
npm start                # GET /departures (stub for now), GET /health
```

Snapshots are saved to `data/dumps/` (gitignored), including the raw SIRI-VM XML and GTFS-RT protobuf.
