import { test } from "node:test";
import assert from "node:assert/strict";
import { openRecipe } from "../src/recipe-replay.js";
const request = { kitId:"sample", seed:42 };
const doc = { schema:"nexusfactory.recipe/1",request,digest:"expected",provenance:[] };
test("file and Library pass the original evidence to validation", async () => {
  const check = async (cmd, input) => {
    assert.equal(cmd,"validate");
    assert.equal(input.digest,doc.digest);
    return {valid:true,verified:true,digest:doc.digest};
  };
  assert.equal((await openRecipe(check,doc)).proof,doc);
  const item = {id:"record",request,digest:doc.digest};
  assert.equal((await openRecipe(check,item,true)).proof,item);
  assert.equal((await openRecipe(check,request)).proof,null);
});
test("reject drift, artifact JSON and partial envelopes", async () => {
  await assert.rejects(openRecipe(async()=>({valid:true,digest:"new"}),doc),/failed replay/);
  await assert.rejects(openRecipe(null,{schemaVersion:"nexusfactory.artifact/1"}),/Artifact/);
  await assert.rejects(openRecipe(null,{request,digest:"bad"}),/Incomplete/);
});
