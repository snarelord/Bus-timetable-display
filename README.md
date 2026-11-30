# Bus-timetable-display

## Proxy (Node 22+)

```sh
npm install
cp .env.example .env     # add your BODS_API_KEY (free, data.bus-data.dft.gov.uk)
npm run gtfs             # download the timetable (~450 MB, at most daily) and build the stop index
npm start                # GET /departures, GET /health
npm test
npm run dump             # snapshot buses in the box: LineRef ↔ PublishedLineName ↔ GTFS route_id/trip_id
npm run dump -- --from data/dumps/<time>   # re-print a saved snapshot offline
```

Everything downloaded lives in `data/` (gitignored): the GTFS zip and index in `data/gtfs/`, live snapshots in `data/dumps/`.
The server builds the index on first start if it's missing and rebuilds it once it's a day old.

## Server (systemd)

Runs on the home server as the `bus-proxy` service; see [deploy/bus-proxy.service](deploy/bus-proxy.service).

```sh
cd ~/bus-timetable-display && git pull && npm ci --omit=dev && sudo systemctl restart bus-proxy   # update
journalctl -u bus-proxy -f                                                                       # logs
```
