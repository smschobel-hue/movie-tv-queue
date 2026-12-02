import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
const require=createRequire(import.meta.url);
const {transform}=require('next/dist/build/swc');
const source=await readFile(new URL('../app/page.js',import.meta.url),'utf8');
const compiled=await transform(source,{filename:'page.js',jsc:{parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}});
const module={exports:{}};
vm.runInNewContext(compiled.code,{module,exports:module.exports,require,fetch:(...args)=>globalThis.fetch(...args),AbortSignal,console,setInterval:()=>1,clearInterval(){},window:{addEventListener(){},removeEventListener(){}},document:{visibilityState:'visible'}});
const Home=module.exports.default;
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
for(const failure of ['network','http','invalid-json']) {
 test(`profile ${failure} failure keeps controls usable`,async()=>{
  globalThis.fetch=async url=>{
   if(url==='/api/queue') return Response.json([]);
   if(failure==='network') throw Error('offline');
   if(failure==='http') return Response.json({error:'unavailable'},{status:500});
   return new Response('{');
  };
  let tree;
  await act(async()=>{tree=TestRenderer.create(React.createElement(Home));});
  assert.ok(tree.root.findAllByType('button').every(button=>!button.props.disabled));
  assert.match(JSON.stringify(tree.toJSON()),/Enter your name to continue/);
  globalThis.fetch=async()=>Response.json({name:'Retry'});
  await act(async()=>tree.root.findByProps({id:'user-name'}).props.onChange({target:{value:'Retry'}}));
  await act(async()=>tree.root.findAllByType('button').find(b=>b.children.includes('Save name')).props.onClick());
  assert.match(JSON.stringify(tree.toJSON()),/Name saved/);
  await act(async()=>tree.unmount());
 });
}
test('late profile response does not overwrite typed name; save can retry',async()=>{
 let resolveProfile;
 const profile=new Promise(resolve=>{resolveProfile=resolve;});
 globalThis.fetch=async(url,options)=>url==='/api/queue'?Response.json([]):options?.method==='PUT'?Response.json({name:'Manual'}):profile;
 let tree;
 await act(async()=>{tree=TestRenderer.create(React.createElement(Home));});
 await act(async()=>tree.root.findByProps({id:'user-name'}).props.onChange({target:{value:'Manual'}}));
 await act(async()=>resolveProfile(Response.json({name:'Old saved name'})));
 assert.equal(tree.root.findByProps({id:'user-name'}).props.value,'Manual');
 await act(async()=>tree.root.findAllByType('button').find(b=>b.children.includes('Save name')).props.onClick());
 assert.match(JSON.stringify(tree.toJSON()),/Name saved/);
 await act(async()=>tree.unmount());
});
test('ratings share one line and omit missing values, while preserving a real TMDB zero',async()=>{
 const rows=[{id:1,title:'Fixture',comment:'Great pick',added_by:'Steve',created_at:'2026-11-30T19:05:00Z',imdb_rating:'8.1',rotten_tomatoes_rating:93,tmdb_rating:'7.8',tmdb_vote_count:'1234'}, {id:2,title:'Zero',imdb_rating:null,rotten_tomatoes_rating:null,tmdb_rating:0,tmdb_vote_count:1}];
 globalThis.fetch=async url=>Response.json(url==='/api/queue'?rows:{name:''});
 let tree;await act(async()=>{tree=TestRenderer.create(React.createElement(Home));});
 const articles=tree.root.findAllByType('article');
 const rowButton = article => article.findByType('h3').findByType('button');
 const details = article => article.findByProps({id: rowButton(article).props['aria-controls']});
 const lines = article => details(article).findAllByType('div').at(1).children
  .filter(child => child.type === 'div')
  .map(line => line.children.map(child => typeof child === 'string' ? child : child.children.join('')).join(''));
 assert.equal(rowButton(articles[0]).props['aria-expanded'], false);
 assert.equal(details(articles[0]).props.hidden, true);
 await act(async () => rowButton(articles[0]).props.onClick());
 assert.deepEqual(lines(articles[0]).filter(line => /IMDb|RT |TMDB/.test(line)), ['Ratings: IMDb 8.1 · RT 93% · TMDB 7.8']);
 assert.ok(details(articles[0]).findAllByType('strong').some(label => label.children.join('') === 'Ratings:'));
 const addedBy = lines(articles[0]).filter(line => line.includes('Added by:'));
 assert.equal(addedBy.length, 1);
 assert.match(addedBy[0], /Steve · /);
 assert.ok(addedBy[0].includes(new Date(rows[0].created_at).toLocaleString()));
 assert.ok(lines(articles[0]).every(line => !line.startsWith('Added:')));
 assert.ok(lines(articles[0]).includes('Comment: Great pick'));
 await act(async () => rowButton(articles[1]).props.onClick());
 assert.equal(details(articles[0]).props.hidden, true);
 assert.deepEqual(lines(articles[1]).filter(line => /IMDb|RT |TMDB/.test(line)), ['Ratings: TMDB 0.0']);
 assert.ok(lines(articles[1]).every(line => !line.startsWith('Comment:')));
 await act(async () => rowButton(articles[1]).props.onClick());
 assert.equal(details(articles[1]).props.hidden, true);
 await act(async()=>tree.unmount());
});
test('legacy nulls, zero votes and invalid TMDB values omit the ratings line',async()=>{
 const rows=[{id:1,title:'Legacy'},{id:2,title:'No votes',tmdb_rating:8,tmdb_vote_count:0},{id:3,title:'Bad value',tmdb_rating:'invalid',tmdb_vote_count:2}];
 globalThis.fetch=async url=>Response.json(url==='/api/queue'?rows:{name:''});
 let tree;await act(async()=>{tree=TestRenderer.create(React.createElement(Home));});
 for (const article of tree.root.findAllByType('article')) {
  await act(async () => article.findByType('button').props.onClick());
  assert.ok(!JSON.stringify(tree.toJSON()).includes('TMDB 8.0'));
 }
 await act(async()=>tree.unmount());
});

async function withSavedQueue(check) {
 const rows = Array.from({ length: 7 }, (_, index) => ({ id: 7 - index, title: `Title ${7 - index}` }));
 globalThis.fetch = async url => Response.json(url === '/api/queue' ? rows : { name: '' });
 let tree;
 await act(async () => { tree = TestRenderer.create(React.createElement(Home)); });

 const headings = () => tree.root.findAllByType('h3').map(heading => heading.findByType('button').children.join(''));
 const search = value => act(async () => tree.root.findByProps({ id: 'saved-search' }).props.onChange({ target: { value } }));
 const expected = rows.map((row, index) => `${index + 1}. ${row.title}`);

 try {
  await check({ tree, headings, search, expected });
 } finally {
  await act(async () => tree.unmount());
 }
}

test('[RC4-001] An unmatched saved-title search keeps the numbered queue visible', async () => {
 await withSavedQueue(async ({ tree, headings, search, expected }) => {
   assert.deepEqual(headings(), expected);
   assert.ok(tree.root.findAllByType('button').every(button => !button.children.some(child => child === 'Show More' || child === 'Show Less')));
   await search('Title 1');
   assert.deepEqual(headings(), ['Title 1']);
   await search('No matches');
   assert.deepEqual(headings(), expected);
   assert.match(JSON.stringify(tree.toJSON()), /No saved titles match your search/);
 });
});

test('[RC4-002] Back to full queue and Escape restore the numbered queue', async () => {
 await withSavedQueue(async ({ tree, headings, search, expected }) => {
  await search('Title 1');
  assert.deepEqual(headings(), ['Title 1']);
   const backButton = () => tree.root.findAllByType('button').find(button => button.children.includes('Back to full queue'));
   await act(async () => backButton().props.onClick());
   assert.deepEqual(headings(), expected);
   assert.equal(backButton(), undefined);
   await search('Title 1');
   await act(async () => tree.root.findByProps({ id: 'saved-search' }).props.onKeyDown({ key: 'Escape', preventDefault() {} }));
   assert.deepEqual(headings(), expected);
   assert.equal(tree.root.findByProps({ id: 'saved-search' }).props.value, '');
 });
});

test('[RC4-004] An existing entry supports add, edit, cancel and clear without changing its position', async () => {
 const rows = [{id:2,title:'Latest'}, {id:1,title:'Existing',created_at:'2026-11-01T12:00:00Z'}];
 const patches = [];
 globalThis.fetch = async (url, options) => {
  if (url === '/api/profile') return Response.json({name:'Steve'});
  assert.notEqual(options?.method, 'DELETE');
  if (options?.method !== 'PATCH') return Response.json(rows);
  const patch = JSON.parse(options.body);
  patches.push(patch);
  rows[1].comment = patch.comment.trim() || null;
  return Response.json({id:1, comment:rows[1].comment});
 };
 let tree;
 await act(async () => { tree = TestRenderer.create(React.createElement(Home)); });
 const article = tree.root.findAllByType('article')[1];
 const row = article.findByType('h3').findByType('button');
 const button = label => article.findAllByType('button').find(candidate => candidate.children.includes(label));
 const click = label => act(async () => button(label).props.onClick());
 const edit = value => act(async () => article.findByType('textarea').props.onChange({target:{value}}));
 const save = () => act(async () => article.findByType('form').props.onSubmit({preventDefault(){}}));
 await act(async () => row.props.onClick());
 assert.equal(button('Remove comment'), undefined);
 assert.ok(button('Remove title'));
 await click('Add comment');
 assert.equal(button('Remove title'), undefined);
 await edit('First note');
 await save();
 assert.ok(button('Edit comment'));
 assert.match(JSON.stringify(tree.toJSON()), /First note/);
 await click('Edit comment');
 assert.equal(article.findByType('textarea').props.value, 'First note');
 await edit('Canceled draft');
 await click('Cancel');
 assert.equal(patches.length, 1);
 await click('Edit comment');
 await edit('Revised note');
 await save();
 assert.match(JSON.stringify(tree.toJSON()), /Revised note/);
 await click('Edit comment');
 await edit('');
 await save();
 assert.ok(button('Add comment'));
 assert.equal(button('Remove comment'), undefined);
 assert.ok(!JSON.stringify(tree.toJSON()).includes('Revised note'));
 await click('Add comment');
 await edit('Remove this note');
 await save();
 await click('Remove comment');
 assert.ok(button('Add comment'));
 assert.equal(button('Remove comment'), undefined);
 assert.ok(!JSON.stringify(tree.toJSON()).includes('Remove this note'));
 assert.equal(row.children.join(''), '2. Existing');
 assert.deepEqual(patches, ['First note', 'Revised note', '', 'Remove this note', ''].map(comment => ({id:'1',comment})));
 await act(async () => tree.unmount());
 await act(async () => { tree = TestRenderer.create(React.createElement(Home)); });
 const reloadedTitle = tree.root.findAllByType('h3')[1].findByType('button');
 assert.equal(reloadedTitle.children.join(''), '2. Existing');
 await act(async () => reloadedTitle.props.onClick());
 assert.ok(tree.root.findAllByType('button').some(candidate => candidate.children.includes('Add comment')));
 await act(async () => tree.unmount());
});

test('expanding a saved title displays its TMDb summary', async () => {
 const rows = [{ id: 2, title: 'Movie' }, { id: 1, title: 'Series' }];
 globalThis.fetch = async (url) => {
  if (url === '/api/queue') return Response.json(rows);
  if (url === '/api/queue?overview=2') return Response.json({ overview: 'A saved movie synopsis.' });
  if (url === '/api/queue?overview=1') return Response.json({ overview: null });
  return Response.json({ name: '' });
 };
 let tree;
 await act(async () => { tree = TestRenderer.create(React.createElement(Home)); });
 const [movie, series] = tree.root.findAllByType('h3').map(heading => heading.findByType('button'));
 assert.doesNotMatch(JSON.stringify(tree.toJSON()), /A saved movie synopsis/);
 await act(async () => movie.props.onClick());
 assert.match(JSON.stringify(tree.toJSON()), /A saved movie synopsis/);
 await act(async () => series.props.onClick());
 assert.match(JSON.stringify(tree.toJSON()), /No summary available/);
 assert.doesNotMatch(JSON.stringify(tree.toJSON()), /A saved movie synopsis/);
 await act(async () => tree.unmount());
});

test('[RC4-003] Adding a title clears the saved search and restores the full numbered queue', async () => {
 const rows = Array.from({ length: 11 }, (_, index) => ({ id: 11 - index, title: `Title ${11 - index}` }));
 const added = { id: 12, title: 'Brokeback Mountain' };
 globalThis.fetch = async (url, options) => {
  if (url === '/api/profile') return Response.json({ name: 'Steve' });
  if (options?.method !== 'POST') return Response.json(rows);
  if (!JSON.parse(options.body).tmdbId) {
   return Response.json({ needsSelection: true, matches: [{ title: added.title, tmdbId: 142, mediaType: 'movie' }] });
  }
  rows.unshift(added);
  return Response.json(added, { status: 201 });
 };
 let tree;
 await act(async () => { tree = TestRenderer.create(React.createElement(Home)); });
 const input = id => tree.root.findByProps({ id });
 const change = (id, value) => act(async () => input(id).props.onChange({ target: { value } }));
 await change('saved-search', 'Brokeback Mountain');
 await change('media-title', 'Brokeback Mountain');
 await act(async () => tree.root.findByType('form').props.onSubmit({ preventDefault() {} }));
 const confirm = tree.root.findAllByType('button').find(button => button.children.includes('Add this title'));
 await act(async () => confirm.props.onClick());
 assert.equal(input('saved-search').props.value, '');
 const headings = tree.root.findAllByType('h3').map(heading => heading.findByType('button').children.join(''));
 assert.equal(headings.length, 12);
 assert.deepEqual(headings, rows.map((row, index) => `${index + 1}. ${row.title}`));
 await act(async () => tree.unmount());
});
