// Keep imported proof separate from editable inputs and newly generated output.
export async function openRecipe(invoke, doc, fromLibrary = false) {
  if (!doc || typeof doc !== "object" || Array.isArray(doc))
    throw Error("Expected a recipe or generation request");
  if (doc.schemaVersion || doc.artifactKind || doc.meshes || doc.deterministicHash)
    throw Error("Artifact JSON cannot be opened as a recipe");
  const envelope = "schema" in doc || "result" in doc || "spine" in doc;
  if (!envelope && !fromLibrary && ("request" in doc || "digest" in doc || "provenance" in doc))
    throw Error("Incomplete recipe file");
  if (!envelope && !fromLibrary)
    return { request: doc, proof: null };
  if (!doc.request || !doc.digest) throw Error("Missing original recipe evidence");
  const check = await invoke("validate", doc);
  if (!check.valid || check.digest !== doc.digest)
    throw Error("Saved recipe failed replay");
  return { request: doc.request, proof: doc, verified: check.verified };
}
