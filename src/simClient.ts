import { simulateTrip, type Scenario, type TripResult } from './physics';
import type { TripJob, TripReply } from './sim.worker';

type Channel = 'final' | 'validate';

interface Pending {
  job: Omit<TripJob, 'id'>;
  resolve: (r: TripResult[] | null) => void;
}

/**
 * Runs whole trips off the main thread. Only the newest job per channel is kept while one is in flight, so dragging a
 * slider never builds a backlog; superseded jobs resolve to null.
 */
export class SimClient {
  private readonly worker: Worker | null;
  private busy: { id: number; channel: Channel; resolve: Pending['resolve'] } | null = null;
  private readonly queue = new Map<Channel, Pending>();
  private nextId = 1;

  constructor() {
    let worker: Worker | null;
    try {
      worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<TripReply>) => {
        const done = this.busy;
        this.busy = null;
        if (done && done.id === e.data.id) done.resolve(e.data.results);
        this.pump();
      };
    } catch {
      worker = null;
    }
    this.worker = worker;
  }

  run(channel: Channel, scn: Scenario, seed: number, speeds: number[]): Promise<TripResult[] | null> {
    if (!this.worker) return Promise.resolve(speeds.map((v) => simulateTrip(scn, seed, v)));
    return new Promise((resolve) => {
      this.queue.get(channel)?.resolve(null);
      this.queue.set(channel, { job: { scn, seed, speeds }, resolve });
      this.pump();
    });
  }

  private pump(): void {
    if (this.busy || !this.worker) return;
    const channel: Channel | undefined = this.queue.has('final')
      ? 'final'
      : this.queue.has('validate')
        ? 'validate'
        : undefined;
    if (!channel) return;
    const pending = this.queue.get(channel)!;
    this.queue.delete(channel);
    const id = this.nextId++;
    this.busy = { id, channel, resolve: pending.resolve };
    this.worker.postMessage({ id, ...pending.job } satisfies TripJob);
  }
}
