export const STORAGE_KEY = "nexusfactory.forge.v2";
const prior = "nexusfactory.forge.v1";
export const MAX_VARIANTS = 150;
const hashPattern = /^sha256:[a-f0-9]{64}$/i;
const keyFor = (r) => r.kitId + ":" + r.hash;
const unique = (a) => [
  ...new Set(
    Array.isArray(a) ? a.filter((x) => typeof x === "string" && x.length) : [],
  ),
];
export function emptyProgress() {
  return {
    version: 2,
    variants: [],
    validated: [],
    discoveries: [],
    awards: [],
  };
}
function validEntry(r) {
  return (
    typeof r?.kitId === "string" &&
    r.kitId.length > 0 &&
    hashPattern.test(r.hash ?? "") &&
    typeof r.seed === "string" &&
    r.seed.length > 0 &&
    r.params &&
    typeof r.params === "object" &&
    !Array.isArray(r.params)
  );
}
function hydrate(data) {
  if (![1, 2].includes(data?.version) || !Array.isArray(data.variants))
    return emptyProgress();
  const seen = new Set(),
    variants = [];
  for (const r of data.variants)
    if (validEntry(r) && !seen.has(keyFor(r))) {
      seen.add(keyFor(r));
      variants.push({
        kitId: r.kitId,
        hash: r.hash,
        seed: r.seed,
        params: structuredClone(r.params),
        version: String(r.version ?? ""),
        fingerprint: typeof r.fingerprint === "string" ? r.fingerprint : null,
        saved: r.saved === true,
      });
    }
  const validated = unique([
    ...unique(data.validated).filter((x) =>
      /^.+:sha256:[0-9a-f]{64}$/i.test(x),
    ),
    ...seen,
  ]);
  return {
    version: 2,
    variants,
    validated,
    discoveries: unique([
      ...unique(data.discoveries),
      ...variants.map((r) => r.kitId),
    ]),
    awards: unique(data.awards).filter((x) =>
      /^(discovery|challenge|family|collection|remix|validatedFactory|curatedRemix):./.test(
        x,
      ),
    ),
  };
}
// A 0.3 client rewrites v2 with only the awards it recognizes on rollback.
const extraKey = "nexusfactory.forge.remix-awards.v1";
const earned = (k) => /^(remix|validatedFactory|curatedRemix):./.test(k);
export function readProgress(storage) {
  let extra = [];
  try {
    extra = unique(JSON.parse(storage?.getItem(extraKey))).filter(earned);
  } catch {}
  for (const key of [STORAGE_KEY, prior])
    try {
      const raw = storage?.getItem(key);
      if (raw) {
        const data = JSON.parse(raw);
        if ([1, 2].includes(data?.version) && Array.isArray(data.variants))
          return hydrate({
            ...data,
            awards: [...unique(data.awards), ...extra],
          });
      }
    } catch {}
  return emptyProgress();
}
export function persistProgress(storage, progress) {
  try {
    if (!storage) return false;
    storage.setItem(STORAGE_KEY, JSON.stringify(progress));
    const extra = progress.awards.filter(earned);
    if (extra.length) storage.setItem(extraKey, JSON.stringify(extra));
    return true;
  } catch {
    return false;
  }
}
const bounded = (list) => {
  let count = 0;
  return list
    .slice()
    .reverse()
    .filter((x) => x.saved || ++count <= MAX_VARIANTS)
    .reverse();
};
export function recordValidated(progress, manifest, artifact, validation) {
  if (
    validation?.valid !== true ||
    !Array.isArray(validation.checks) ||
    !validation.checks.length ||
    !validation.checks.every((c) => c?.pass === true) ||
    artifact?.kitId !== manifest?.id
  )
    return { progress, added: false };
  const entry = {
    kitId: manifest.id,
    hash: artifact.deterministicHash,
    seed: artifact.seed,
    params: artifact.params,
    version: String(manifest.version ?? ""),
    fingerprint: manifest.contentFingerprint ?? null,
    saved: false,
  };
  if (!validEntry(entry)) return { progress, added: false };
  if (progress.version !== 2) progress = hydrate(progress);
  const key = keyFor(entry),
    added = !progress.validated.includes(key);
  if (progress.variants.some((r) => keyFor(r) === key))
    return { progress, added: false };
  return {
    progress: {
      ...progress,
      variants: bounded([...progress.variants, structuredClone(entry)]),
      validated: added ? [...progress.validated, key] : progress.validated,
      discoveries: progress.discoveries.includes(entry.kitId)
        ? progress.discoveries
        : [...progress.discoveries, entry.kitId],
    },
    added,
  };
}
export function toggleSaved(progress, id, hash) {
  return {
    ...progress,
    variants: bounded(
      progress.variants.map((v) =>
        v.kitId === id && v.hash === hash ? { ...v, saved: !v.saved } : v,
      ),
    ),
  };
}
export const familyOf = (m) =>
  m.metadata?.family ??
  m.producer?.family ??
  m.family ??
  m.editor?.category ??
  "Other";
export const collectionOf = (m) =>
  m.metadata?.collection ??
  (m.provider === "operator"
    ? "Operations"
    : m.provider === "part"
      ? "Foundation"
      : (m.producer?.family ?? m.family ?? "Other"));
export const rewards = {
  discovery: 10,
  remix: 50,
  validatedFactory: 150,
  curatedRemix: 500,
  challenge: 100,
  family: 250,
  collection: 500,
};
// Pay once per creative change, independent of the copy ID or version number.
export function awardRemix(progress, { fingerprint, publication }) {
  const awards = new Set(progress.awards);
  if (/^sha256:[a-f0-9]{64}$/.test(fingerprint)) {
    awards.add("remix:first");
    awards.add("validatedFactory:" + fingerprint);
  }
  if (publication) awards.add("curatedRemix:" + publication);
  return { ...progress, awards: [...awards] };
}
export function groups(catalog, progress, get = familyOf) {
  const seen = new Set(progress.discoveries),
    rows = new Map();
  for (const m of catalog) {
    const name = get(m);
    if (!rows.has(name)) rows.set(name, { name, total: 0, found: 0 });
    const row = rows.get(name);
    row.total++;
    if (seen.has(m.id)) row.found++;
  }
  return [...rows.values()].sort(
    (a, b) =>
      b.found / b.total - a.found / a.total || a.name.localeCompare(b.name),
  );
}
// A restored v1 record already counts as discovery. Do not pay retroactive bonuses on load.
export function advance(progress, catalog, id) {
  const m = catalog.find((x) => x.id === id);
  if (!m) return progress;
  const awards = new Set(progress.awards);
  if (!progress.discoveries.includes(id)) {
    progress = { ...progress, discoveries: [...progress.discoveries, id] };
    awards.add("discovery:" + id);
  }
  if (
    progress.validated.filter((k) => k.startsWith(id + ":sha256:")).length >= 5
  )
    awards.add("challenge:" + id);
  for (const [kind, get] of [
    ["family", familyOf],
    ["collection", collectionOf],
  ]) {
    const key = get(m),
      group = groups(catalog, progress, get).find((g) => g.name === key);
    if (group && group.total === group.found) awards.add(kind + ":" + key);
  }
  return { ...progress, awards: [...awards] };
}
export function summarizeProgress(progress, catalog = [], kitId = null) {
  if (progress.version !== 2) progress = hydrate(progress);
  const ids = new Set(catalog.map((x) => (typeof x === "string" ? x : x.id)));
  const xp =
    progress.validated.length * 25 +
    progress.awards.reduce((n, k) => n + (rewards[k.split(":")[0]] ?? 0), 0);
  const current = progress.validated.filter((k) =>
    k.startsWith(kitId + ":sha256:"),
  ).length;
  return {
    xp,
    level: 1 + Math.floor(xp / 250),
    levelXp: xp % 250,
    levelTarget: 250,
    discovered: progress.discoveries.filter((x) => ids.has(x)).length,
    total: ids.size,
    unique: progress.validated.length,
    saved: progress.variants.filter((r) => r.saved).length,
    current,
    challenge: Math.min(current, 5),
    challengeTarget: 5,
  };
}
export function artifactMetrics(artifact, validation, elapsed) {
  const s = artifact?.statistics ?? {},
    result = [];
  if (artifact?.image)
    result.push([
      "Resolution",
      `${artifact.image.width} × ${artifact.image.height}`,
    ]);
  for (const [key, label] of [
    ["meshCount", "Meshes"],
    ["triangleCount", "Triangles"],
    ["vertexCount", "Vertices"],
    ["materialCount", "Materials"],
    ["textureCount", "Textures"],
    ["frameCount", "Frames"],
  ])
    if (Number.isFinite(s[key]))
      result.push([label, s[key].toLocaleString("en-US")]);
  if (Number.isFinite(elapsed) && elapsed >= 0)
    result.push(["Generation", `${elapsed.toFixed(1)} ms`]);
  if (validation?.valid === true)
    result.push([
      "Validation",
      `${validation.checks?.filter((c) => c.pass).length ?? 0}/${validation.checks?.length ?? 0}`,
    ]);
  return result.slice(0, 6);
}
