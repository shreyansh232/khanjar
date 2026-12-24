// Cuts one part of the town away from the page, which stays free to draw and to answer meanwhile.
import { cutTown, type Part } from './cutTown';
import { packPlot, packRest, type PlotParcel, type RestParcel } from './parcel';

/** Many plots, then what is left. */
export type TownMessage = { readonly plot: PlotParcel } | { readonly rest: RestParcel };

function send(put: (lent: ArrayBuffer[]) => TownMessage): void {
  const lent: ArrayBuffer[] = [];
  const message = put(lent);
  self.postMessage(message, { transfer: lent });
}

self.onmessage = ({ data }: MessageEvent<Part>): void => {
  const rest = cutTown(data, (plot) => send((lent) => ({ plot: packPlot(plot, lent) })));
  send((lent) => ({ rest: packRest(rest, lent) }));
};
