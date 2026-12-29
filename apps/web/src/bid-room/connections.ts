export type Connection = { fromId: string; toId: string; path: string };

type Item = { id: string };

export const mapWidth = 100;

export function drawConnections<From extends Item, To extends Item>(
  from: readonly From[],
  to: readonly To[],
  height: number,
  isConnected: (from: From, to: To) => boolean,
): Connection[] {
  return from.flatMap((start, startIndex) =>
    to.flatMap((end, endIndex) =>
      isConnected(start, end)
        ? [
            {
              fromId: start.id,
              toId: end.id,
              path: drawCurve(
                centerOf(startIndex, from.length, height),
                centerOf(endIndex, to.length, height),
              ),
            },
          ]
        : [],
    ),
  );
}

function centerOf(index: number, count: number, height: number): number {
  return ((index + 0.5) * height) / count;
}

function drawCurve(startY: number, endY: number): string {
  const middle = mapWidth / 2;
  return startY === endY
    ? `M0 ${startY}H${mapWidth}`
    : `M0 ${startY}C${middle} ${startY} ${middle} ${endY} ${mapWidth} ${endY}`;
}
