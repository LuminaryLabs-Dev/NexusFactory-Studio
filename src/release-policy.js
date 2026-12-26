export const stages = Object.freeze([
  "scaffolded",
  "prototyped",
  "functional",
  "composable",
  "validated",
  "in-review",
  "curated",
  "deprecated",
  "archived",
]);
export const stageOf = (m) => m.producer?.lifecycle?.stage ?? m.lifecycle?.stage ?? "legacy";
export const production = (m) => ["curated", "legacy"].includes(stageOf(m));
export const preview = (m) =>
  production(m) ||
  [
    "prototyped",
    "functional",
    "composable",
    "validated",
    "in-review",
    "deprecated",
  ].includes(stageOf(m));
export const selectStage = (list, stage) =>
  list.filter(
    (m) =>
      stage === "all" ||
      (stage === "production" ? production(m) : stageOf(m) === stage),
  );
export function pinnedRegistry(value) {
  const ref = value.trim() || "main";
  if (!/^(?:main|[a-f0-9]{40})$/.test(ref))
    throw Error("Use a full Kits commit SHA or main.");
  return (
    "https://cdn.jsdelivr.net/gh/LuminaryLabs-Dev/NexusFactory-Kits@" +
    ref +
    "/registry.json"
  );
}
export function verifyPortable(m, kit) {
  if (!m.lifecycle && !m.producer) return;
  if (
    !stages.includes(stageOf(m)) ||
    kit?.manifest?.version !== m.version ||
    kit.manifest.contentFingerprint !== m.contentFingerprint ||
    stageOf(kit.manifest) !== stageOf(m)
  )
    throw Error(
      "Registry and source disagree for " +
        m.id +
        ". Reload the pinned revision.",
    );
}
