import express from 'express';
import { config } from './config.js';

const app = express();

app.get('/health', (req, res) => res.json({ ok: true }));

// Placeholder until the GTFS loader (step 2) and live matching (steps 3-4) exist.
// Shape: [{ line, dest, mins, live: true } | { line, dest, time: "HH:MM", live: false }]
app.get('/departures', (req, res) => res.json([]));

app.listen(config.port, () => console.log(`bus proxy listening on http://localhost:${config.port}`));
