/* v1.0.0-rc.2 — 2026-10-30: approved permanent history, saved-title search, no watched status. */
/* v1.0.0-rc.1 — 2026-10-30: API contract tests with isolated SQL and metadata mocks. */
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import assert from 'node:assert/strict';
let sqlCalls = [], queryResult = [], fetched = [], failDb = false, overviewDetails;
const context = vm.createContext({ Response, URL, Number, String, Set, Array, Object, AbortSignal,
  process: { env: { TMDB_READ_ACCESS_TOKEN: 'test', OMDB_API_KEY: 'test' } },
  console: { error() {}, warn() {} },
  fetch: async (url) => {
    fetched.push(String(url));
    if (url.searchParams.has('append_to_response') && overviewDetails) return Response.json(overviewDetails);
    if (String(url).includes('/search/multi')) return Response.json({results:[{id:42,media_type:'movie',title:'Test',release_date:'2024-01-01'}]});
    if (String(url).includes('omdbapi')) return Response.json({Response:'True',imdbRating:'8.1',Ratings:[{Source:'Rotten Tomatoes',Value:'93%'}]});
    return Response.json({id:42,title:'Test',release_date:'2024-01-01',imdb_id:'tt42',vote_average:7.8,vote_count:1234,credits:{cast:[{name:'Actor'}]},'watch/providers':{results:{US:{flatrate:[{provider_name:'Service'}]}}}});
  }
});
const db = new vm.SyntheticModule(['sql'], function() {
 this.setExport('sql',async (strings,...values) => { sqlCalls.push({text:strings.join('?'),values}); if(failDb) throw Error('private'); return queryResult; });
}, {context});
const api = new vm.SourceTextModule(await readFile(new URL('../app/api/queue/route.js',import.meta.url),'utf8'), {context});
const ratings = new vm.SourceTextModule(await readFile(new URL('../lib/ratings.mjs',import.meta.url),'utf8'), {context});
await ratings.link(() => {throw Error('Unexpected ratings import');});
await api.link((specifier) => { if(specifier==='../../../lib/ratings.mjs') return ratings; assert.equal(specifier,'../../../lib/db'); return db; });
await api.evaluate();
const {GET,POST,PATCH,DELETE} = api.namespace;
const req = (body, origin='https://queue.example') => new Request('https://queue.example/api/queue',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
let count=0;
async function test(name, fn) { await fn(); count++; console.log('PASS', name); }
await test('GET returns shared rows in deterministic newest-first order',async()=>{queryResult=[{id:2},{id:1}]; assert.equal((await GET()).status,200); assert.match(sqlCalls.at(-1).text,/created_at DESC NULLS LAST, id DESC/);});
await test('expanded titles show U.S. movie and TV content ratings when available', async () => {
 const request = new Request('https://queue.example/api/queue?overview=3');
 queryResult = [{tmdb_id:42, media_type:'movie'}];
 overviewDetails = {overview:' Test summary ', release_dates:{results:[
   {iso_3166_1:'GB', release_dates:[{type:3, certification:'15'}]},
   {iso_3166_1:'US', release_dates:[
     {type:4, certification:'R'}, {type:3, certification:' '}, {type:3, certification:' PG-13 '},
   ]},
 ]}};
 assert.deepEqual(await (await GET(request)).json(), {overview:'Test summary', contentRating:'PG-13'});
 assert.equal(new URL(fetched.at(-1)).searchParams.get('append_to_response'), 'release_dates');

 queryResult = [{tmdb_id:42, media_type:'tv'}];
 overviewDetails = {overview:'TV summary', content_ratings:{results:[
   {iso_3166_1:'GB', rating:'15'}, {iso_3166_1:'US', rating:'TV-MA'},
 ]}};
 assert.deepEqual(await (await GET(request)).json(), {overview:'TV summary', contentRating:'TV-MA'});
 assert.equal(new URL(fetched.at(-1)).searchParams.get('append_to_response'), 'content_ratings');

 overviewDetails.content_ratings.results.pop();
 assert.deepEqual(await (await GET(request)).json(), {overview:'TV summary', contentRating:null});
 queryResult = [{tmdb_id:null, media_type:null}];
 assert.deepEqual(await (await GET(request)).json(), {overview:null, contentRating:null});
 overviewDetails = undefined;
});
await test('blank name rejected', async()=>assert.equal((await POST(req({title:'Test'}))).status,400));
await test('malformed JSON rejected',async()=>assert.equal((await POST(new Request('https://queue.example',{method:'POST',body:'{'}))).status,400));
await test('cross-origin mutation rejected',async()=>assert.equal((await POST(req({title:'Test',addedBy:'Steve'},'https://other.example'))).status,403));
await test('search requires confirmation and does not insert',async()=>{let before=sqlCalls.length;let r=await POST(req({title:'Test',addedBy:'Steve'}));assert.equal((await r.json()).needsSelection,true);assert.equal(sqlCalls.length,before);});
await test('selected title binds schema-aligned metadata and ratings',async()=>{queryResult=[{id:3}];let r=await POST(req({title:'Test',addedBy:'Steve',tmdbId:42,mediaType:'movie'})); assert.equal(r.status,201); assert.deepEqual(Array.from(sqlCalls.at(-1).values).slice(0,12),['Test','Movie',2024,'Service',8.1,93,'Actor','Steve',42,'movie',7.8,1234]);assert.match(sqlCalls.at(-1).text,/ON CONFLICT DO NOTHING/);});
await test('optional comments validate and bind only on insertion', async () => {
 const request = {title:'Test', addedBy:'Steve', tmdbId:42, mediaType:'movie'};
 queryResult = [{id:3}];
 const before = fetched.length;
 for (const comment of [42, 'x'.repeat(501)]) {
   assert.equal((await POST(req({...request, comment}))).status, 400);
 }
 assert.equal(fetched.length, before);
 for (const [comment, expected] of [['  Great pick  ', 'Great pick'], ['  ', null], ['x'.repeat(500), 'x'.repeat(500)], [undefined, null]]) {
   assert.equal((await POST(req({...request, comment}))).status, 201);
   assert.equal(sqlCalls.at(-1).values.at(-1), expected);
 }
});
await test('comment history adds named posts and edits or clears one comment by title and comment ID', async () => {
 const entry = { id:'4', author:'Steve', comment:'New note', created_at:'2026-12-03T16:45:00Z' };
 queryResult = [entry];
 const created = await POST(req({queueId:'3', author:' Steve ', comment:' New note '}));
 assert.equal(created.status, 201);
 assert.deepEqual(await created.json(), entry);
 assert.match(sqlCalls.at(-1).text, /INSERT INTO queue_comments/);
 assert.deepEqual(sqlCalls.at(-1).values, ['Steve', 'New note', '3']);
 assert.equal((await POST(req({queueId:'3', author:'Steve', comment:'   '}))).status, 400);
 const edited = await PATCH(req({id:'3', commentId:'4', comment:'Edited'}));
 assert.equal(edited.status, 200);
 assert.match(sqlCalls.at(-1).text, /SET comment = \? WHERE id = \? AND queue_id = \?/);
 assert.deepEqual(sqlCalls.at(-1).values, ['Edited', '4', '3']);
 assert.equal((await PATCH(req({id:'3', commentId:'4', comment:' '}))).status, 200);
 assert.match(sqlCalls.at(-1).text, /DELETE FROM queue_comments WHERE id = \? AND queue_id = \?/);
 assert.deepEqual(sqlCalls.at(-1).values, ['4', '3']);
 assert.equal((await PATCH(req({id:'3', commentId:'bad', comment:' '}))).status, 400);
 queryResult = [];
 assert.equal((await PATCH(req({id:'3', commentId:'4', comment:'Edited'}))).status, 404);
});
await test('existing comments can be added, edited, or cleared without modifying other fields', async () => {
 for (const [draft, comment] of [[' New note ', 'New note'], ['Edited note', 'Edited note'], [' ', null]]) {
   queryResult = [{id:3, comment}];
   const response = await PATCH(req({id:'3', comment:draft}));
   assert.equal(response.status, 200);
   assert.deepEqual(await response.json(), {id:3, comment});
   assert.match(sqlCalls.at(-1).text, /UPDATE queue SET comment = \? WHERE id = \? RETURNING id, comment/);
   assert.deepEqual(sqlCalls.at(-1).values, [comment, '3']);
 }
});
await test('comment updates reject invalid, missing, and cross-origin requests', async () => {
 const before = sqlCalls.length;
 for (const body of [{id:'3'}, {id:'3',comment:null}, {id:'3',comment:'x'.repeat(501)}, {id:'invalid',comment:''}]) {
   assert.equal((await PATCH(req(body))).status, 400);
 }
 assert.equal((await PATCH(req({id:'3',comment:''}, 'https://other.example'))).status, 403);
 assert.equal(sqlCalls.length, before);
 queryResult = [];
 assert.equal((await PATCH(req({id:'3',comment:''}))).status, 404);
});
await test('duplicate yields 409',async()=>{queryResult=[];assert.equal((await POST(req({title:'Test',addedBy:'Steve',tmdbId:42,mediaType:'movie'}))).status,409);});
await test('invalid ID rejected before SQL',async()=>assert.equal((await DELETE(req({id:'1; DROP TABLE queue'}))).status,400));
await test('missing row yields 404',async()=>{queryResult=[];assert.equal((await DELETE(req({id:'1'}))).status,404);});
await test('shared removal succeeds',async()=>{queryResult=[{id:1}];assert.equal((await DELETE(req({id:'1'}))).status,200);assert.match(sqlCalls.at(-1).text,/DELETE FROM queue/);});
await test('database failures return generic errors',async()=>{failDb=true;const r=await GET();assert.equal(r.status,500);assert.equal((await r.json()).error,'Failed to load queue');});
console.log(`${count} API checks passed. These mocks do not verify a live database or metadata service.`);
