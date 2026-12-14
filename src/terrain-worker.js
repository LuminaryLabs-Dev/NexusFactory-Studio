onmessage = async ({ data: { seed, url } }) => {
  const { terrain, forest } = await import(url);
  const ground = terrain(seed),
    tiles = [];
  const total = forest(seed, ground, (tile) => tiles.push(tile));
  postMessage({ ground, tiles, total }, [
    ground.xyz.buffer,
    ground.index.buffer,
    ground.elevation.buffer,
    ...tiles.map((t) => t.buffer),
  ]);
};
