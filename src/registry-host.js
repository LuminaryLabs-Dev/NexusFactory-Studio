import {verifyPortable} from "./release-policy.js";
const REGISTRY_SCHEMA = "nexusfactory.registry/1";

function clone(value) { return structuredClone(value); }
function defaultNonce() { return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`; }
function cacheBustedUrl(value, nonce) {
  const source = String(value);
  try {
    const url = new URL(source);
    url.searchParams.set("load", String(nonce));
    return url.href;
  } catch {
    const hashIndex = source.indexOf("#");
    const base = hashIndex >= 0 ? source.slice(0, hashIndex) : source;
    const hash = hashIndex >= 0 ? source.slice(hashIndex) : "";
    const separator = base.includes("?") ? "&" : "?";
    return `${base}${separator}load=${encodeURIComponent(String(nonce))}${hash}`;
  }
}

function assertSnapshot(snapshot) {
  if (!snapshot || snapshot.schemaVersion !== REGISTRY_SCHEMA) throw new TypeError(`Unsupported registry schema: ${snapshot?.schemaVersion ?? "missing"}`);
  if (!Array.isArray(snapshot.domains) || !Array.isArray(snapshot.kits)) throw new TypeError("Registry requires domains[] and kits[].");
  if (!snapshot.capabilityGraph?.valid) {
    const missing = snapshot.capabilityGraph?.missing ?? [];
    throw new TypeError(`Registry capability graph is invalid: ${JSON.stringify(missing)}`);
  }
  const domainPaths = new Set(snapshot.domains.map((domain) => domain.domainPath));
  for (const kit of snapshot.kits) if (!domainPaths.has(kit.domainPath)) throw new TypeError(`Kit ${kit.id} references missing domain ${kit.domainPath}`);
  return snapshot;
}

export class RegistryHost {
  constructor({ fetcher = globalThis.fetch?.bind(globalThis), importer = (url) => import(url), nonceFactory = defaultNonce } = {}) {
    this.fetcher = fetcher;
    this.importer = importer;
    this.nonceFactory = nonceFactory;
    this.registryUrl = null;
    this.snapshotValue = null;
    this.moduleCache = new Map();
    this.moduleNonce = this.nonceFactory();
  }

  async load(registryUrl) {
    if (!this.fetcher) throw new TypeError("RegistryHost requires fetch support.");
    const sourceUrl = String(registryUrl);
    const requestUrl = cacheBustedUrl(sourceUrl, this.nonceFactory());
    const response = await this.fetcher(requestUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`Registry request failed (${response.status}) for ${sourceUrl}`);
    return this.loadSnapshot(await response.json(), sourceUrl);
  }

  loadSnapshot(snapshot, registryUrl = "file:///registry.json") {
    this.snapshotValue = clone(assertSnapshot(snapshot));
    this.registryUrl = String(registryUrl);
    this.byId = new Map(this.snapshotValue.kits.map(m=>[m.id,m]));
    if(this.byId.size!==snapshot.kits.length)throw Error("Duplicate kit identity");
    const ids=new Set(this.byId.keys());for(const recipe of snapshot.recipes??[]){if(!recipe.id||ids.has(recipe.id))throw Error("Duplicate recipe identity");ids.add(recipe.id)}
    this.moduleNonce = this.nonceFactory();
    this.moduleCache.clear();
    return this.snapshot();
  }

  snapshot() {
    if (!this.snapshotValue) throw new Error("No registry loaded.");
    return clone(this.snapshotValue);
  }

  listDomains() { return clone(this.snapshotValue.domains); }
  listKits() { return clone(this.snapshotValue.kits); }
  getKit(id) { return clone(this.byId?.get(String(id)) ?? null); }
  getDomainByPath(path) { return this.listDomains().find((domain) => domain.domainPath === String(path)) ?? null; }

  kitsForDomain(domainPath, { includeChildren = false } = {}) {
    const path = String(domainPath);
    return clone(this.snapshotValue.kits.filter((kit) => includeChildren ? (kit.domainPath === path || kit.domainPath.startsWith(`${path}:`)) : kit.domainPath === path));
  }

  domainTree() {
    const domains = this.listDomains();
    const byParent = new Map();
    for (const domain of domains) {
      const key = domain.parentDomainPath ?? "__root__";
      byParent.set(key, [...(byParent.get(key) ?? []), domain]);
    }
    const build = (parent) => (byParent.get(parent) ?? []).sort((a, b) => a.domainPath.localeCompare(b.domainPath)).map((domain) => ({
      domain,
      kits: this.kitsForDomain(domain.domainPath),
      children: build(domain.domainPath)
    }));
    return build("__root__");
  }

  resolveModuleUrl(manifest) {
    const modulePath = manifest?.source?.module;
    if (!modulePath) throw new TypeError(`Kit ${manifest?.id ?? "unknown"} does not declare source.module.`);
    const url = new URL(modulePath, this.registryUrl);
    if (manifest.contentFingerprint && !manifest.lifecycle) url.searchParams.set("v", manifest.contentFingerprint);
    url.searchParams.set("load", this.moduleNonce);
    return url.href;
  }

  async loadKit(id) {
    const manifest = this.getKit(id);
    if (!manifest) throw new RangeError(`Unknown kit: ${id}`);
    if (this.moduleCache.has(manifest.id)) return this.moduleCache.get(manifest.id);
    const url = this.resolveModuleUrl(manifest);
    const module = await this.importer(url);
    const exportName = manifest.source?.exportName ?? "kit";
    let kit = module[exportName] ?? module.default;
    if(manifest.producer){
      const {connect}=await this.importer(new URL("src/unified/bridge.js",this.registryUrl).href);
      kit=connect(manifest,kit);
    }
    if (!kit?.services) throw new TypeError(`Kit module ${url} does not expose ${exportName}.services.`);
    if (kit.manifest?.id && kit.manifest.id !== manifest.id) throw new TypeError(`Kit manifest mismatch: registry=${manifest.id}, module=${kit.manifest.id}`);
    verifyPortable(manifest,kit);
    if(this.resolveModuleUrl(manifest)!==url)throw Error("Registry changed during load");
    this.moduleCache.set(manifest.id, kit);
    return kit;
  }
}
