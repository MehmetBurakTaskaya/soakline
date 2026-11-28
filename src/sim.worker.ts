import { simulateTrip, type Scenario, type TripResult } from './physics';

export interface TripJob {
  id: number;
  scn: Scenario;
  seed: number;
  speeds: number[];
}

export interface TripReply {
  id: number;
  results: TripResult[];
}

self.onmessage = (e: MessageEvent<TripJob>) => {
  const { id, scn, seed, speeds } = e.data;
  const reply: TripReply = { id, results: speeds.map((v) => simulateTrip(scn, seed, v)) };
  (self as unknown as Worker).postMessage(reply);
};
