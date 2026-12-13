import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
const require=createRequire(new URL('../app/page.js', import.meta.url));
const {transform}=require('next/dist/build/swc');
const source=await readFile(new URL('../app/page.js',import.meta.url),'utf8');
const compiled=await transform(source,{filename:'page.js',jsc:{parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}});
const module={exports:{}};
let setupResponse = () => Response.json({ setupAvailable: false });
vm.runInNewContext(compiled.code,{module,exports:module.exports,require,process:{env:{NEXT_PUBLIC_BUILD_TIMESTAMP:'2026-12-03T19:15:00.000Z'}},fetch:(url,...args)=>url==='/api/setup'?setupResponse():globalThis.fetch(url,...args),AbortController,AbortSignal,console,setInterval:()=>1,clearInterval(){},window:{addEventListener(){},removeEventListener(){}},document:{visibilityState:'visible'}});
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
  await act(async()=>tree.root.findByType('form').props.onSubmit({ preventDefault() {} }));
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
 assert.ok(details(articles[0]).findAllByType('span').some(span => span.children.includes('Great pick')));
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
   const warning = tree.root.findAllByType('span').find(span => span.children.join('').includes('No saved titles match your search'));
   assert.equal(warning.props.style.color, '#b91c1c');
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

test('[RC4-004] Comments can be added, edited, or cleared without moving the title', async () => {
 const originalTime = '2026-12-02T16:45:00Z';
 const postedTime = '2026-12-03T16:45:00Z';
 const rows = [{ id: 2, title: 'Latest' }, { id: 1, title: 'Existing', comment: 'Legacy note', comments: [
  { id: '1', author: 'Pat', created_at: originalTime, comment: 'Earlier note' },
 ] }];
 const entry = rows[1];
 globalThis.fetch = async (url, options) => {
  if (url === '/api/profile') return Response.json({ name: 'Steve' });
  if (url.startsWith('/api/queue?overview=')) return Response.json({ overview: null });
  assert.notEqual(options?.method, 'DELETE');
  if (!options?.method) return Response.json(rows);
  const body = JSON.parse(options.body);
  if (options.method === 'POST') {
   assert.deepEqual(body, { queueId: '1', author: 'Steve', comment: 'New note' });
   const posted = { id: '2', author: body.author, comment: body.comment, created_at: postedTime };
   entry.comments.unshift(posted);
   return Response.json(posted, { status: 201 });
  }
  assert.equal(options.method, 'PATCH');
  assert.equal(body.id, '1');
  const index = entry.comments.findIndex(comment => comment.id === body.commentId);
  if (body.commentId === undefined) {
   entry.comment = body.comment || null;
   return Response.json({ id: '1', comment: entry.comment });
  }
  assert.ok(index >= 0);
  if (!body.comment.trim()) {
   entry.comments.splice(index, 1);
   return Response.json({ id: body.commentId });
  }
  entry.comments[index].comment = body.comment;
  return Response.json(entry.comments[index]);
 };
 let tree;
 await act(async () => { tree = TestRenderer.create(React.createElement(Home)); });
 const article = () => tree.root.findAllByType('article')[1];
 const button = (label, index = 0) => article().findAllByType('button').filter(button => button.children.includes(label))[index];
 const click = (label, index) => act(async () => button(label, index).props.onClick());
 const edit = value => act(async () => article().findByType('textarea').props.onChange({ target: { value } }));
 const save = () => act(async () => article().findByType('form').props.onSubmit({ preventDefault() {} }));
 const open = () => act(async () => article().findByType('h3').findByType('button').props.onClick());
 const times = () => article().findAllByType('time').map(time => time.props.dateTime);
 const rendered = () => JSON.stringify(article().findAllByType('span').map(span => span.children));
 await open();
 assert.deepEqual(times(), [originalTime]);
 assert.match(rendered(), /Legacy note/);
 await click('Add comment');
 assert.equal(button('Remove title'), undefined);
 await edit('New note');
 await save();
 assert.deepEqual(times(), [postedTime, originalTime]);
 const headings = article().findAllByType('strong');
 assert.ok(headings.some(label => label.children.includes('Comments:')));
 const author = headings.find(label => label.children.includes('Steve'));
 assert.ok(author);
 const actions = button('Edit').parent;
 assert.equal(actions.parent, author.parent);
 assert.deepEqual(actions.findAllByType('button').map(action => action.children.join('')), ['Edit', 'Remove']);
 await click('Edit', 1);
 await edit('Canceled edit');
 await click('Cancel');
 assert.match(rendered(), /Earlier note/);
 await click('Edit', 1);
 await edit('Edited earlier note');
 await save();
 assert.deepEqual(times(), [postedTime, originalTime]);
 assert.deepEqual(JSON.parse(rendered()), [['New note'], ['Edited earlier note'], ['Legacy note']]);
 await click('Remove');
 await click('Edit');
 await edit(' ');
 await save();
 await click('Remove');
 assert.equal(button('Remove'), undefined);
 await act(async () => tree.unmount());
 await act(async () => { tree = TestRenderer.create(React.createElement(Home)); });
 assert.equal(article().findByType('h3').findByType('button').children.join(''), '2. Existing');
 await open();
 assert.deepEqual(times(), []);
 assert.ok(button('Add comment'));
 assert.equal(button('Remove'), undefined);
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

test('[RC4-005] A duplicate warning is red and identifies the full queue row', async () => {
 globalThis.fetch = async (url, options) => {
  if (url === '/api/profile') return Response.json({ name: 'Steve' });
  if (!options?.method) return Response.json([{ id: 2, title: 'Latest' }, { id: 1, title: 'Existing' }]);
  const payload = JSON.parse(options.body);
  if (payload.title === 'No matches') return Response.json({ error: 'No matching movie or TV series was found' }, { status: 404 });
  if (!payload.tmdbId) {
   return Response.json({ needsSelection: true, matches: [{ title: 'Existing', tmdbId: 42, mediaType: 'movie' }] });
  }
  return Response.json({ error: 'This title is already in the queue', position: 2 }, { status: 409 });
 };
 let tree;
 await act(async () => { tree = TestRenderer.create(React.createElement(Home)); });
 const search = async title => {
  await act(async () => tree.root.findByProps({ id: 'media-title' }).props.onChange({ target: { value: title } }));
  await act(async () => tree.root.findByType('form').props.onSubmit({ preventDefault() {} }));
 };
 await search('No matches');
 const noMatches = tree.root.findAllByProps({ role: 'status' }).find(node => node.children.join('').includes('No matching movie'));
 assert.equal(noMatches.props.style.color, '#b91c1c');
 await search('Existing');
 const confirm = tree.root.findAllByType('button').find(button => button.children.includes('Add this title'));
 await act(async () => confirm.props.onClick());
 const warning = tree.root.findAllByProps({ role: 'status' }).find(node => node.children.join('').includes('already in the queue'));
 assert.match(warning.children.join(''), /\(row #2\)\./);
 assert.equal(warning.props.style.color, '#b91c1c');
 assert.equal(tree.root.findAllByType('article').length, 2);
 await act(async () => tree.unmount());
});

test('the footer identifies the build time in Eastern time', async () => {
 globalThis.fetch = async url => Response.json(url === '/api/queue' ? [] : { name: '' });
 let tree;
 await act(async () => { tree = TestRenderer.create(React.createElement(Home)); });
 const buildTime = tree.root.findByType('footer').findByType('time');
 assert.equal(buildTime.props.dateTime, '2026-12-03T19:15:00.000Z');
 assert.match(buildTime.children.join(''), /Dec 3, 2026.*2:15.*PM ET/);
 await act(async () => tree.unmount());
});

test('first-time users save a name before adding titles and returning users start in the title field', async () => {
 let persistedName = '';
 const focus = [];
 const searches = [];
 globalThis.fetch = async (url, options) => {
  if (url === '/api/profile') {
   if (options?.method === 'PUT') persistedName = JSON.parse(options.body).name;
   return Response.json({ name: persistedName });
  }
  if (options?.method === 'POST') {
   searches.push(JSON.parse(options.body));
   return Response.json({ needsSelection: true, matches: [] });
  }
  return Response.json([{ id: 1, title: 'Saved title' }]);
 };
 let tree;
 const mount = () => act(async () => {
  tree = TestRenderer.create(React.createElement(Home), {
   createNodeMock: element => ['user-name', 'media-title'].includes(element.props.id)
    ? { value: element.props.value, focus() {}, setSelectionRange() { focus.push(element.props.id); } }
    : null,
  });
 });
 const input = id => tree.root.findByProps({ id });
 const change = (id, value) => act(async () => input(id).props.onChange({ target: { value } }));
 const submit = () => act(async () => tree.root.findByType('form').props.onSubmit({ preventDefault() {} }));

 await mount();
 assert.equal(focus.at(-1), 'user-name');
 assert.equal(input('media-title').props.disabled, true);
 await change('saved-search', 'Saved');
 assert.ok(tree.root.findAllByProps({ role: 'status' }).some(status => status.children.join('') === '1 matching title.'));
 await submit();
 assert.equal(input('user-name').props['aria-invalid'], true);

 await change('user-name', ' Steve ');
 await submit();
 assert.equal(persistedName, 'Steve');
 assert.equal(input('media-title').props.disabled, false);
 assert.equal(focus.at(-1), 'media-title');
 assert.deepEqual(searches, []);
 await change('media-title', 'The Matrix');
 await submit();
 assert.deepEqual(searches, [{ title: 'The Matrix', addedBy: 'Steve', comment: '' }]);

 await act(async () => tree.unmount());
 focus.length = 0;
 await mount();
 assert.equal(input('user-name').props.value, 'Steve');
 assert.deepEqual(focus, ['media-title']);
 await act(async () => tree.unmount());
});

test('the title page shows the disabled entry form while setup is required', async () => {
 setupResponse = () => Response.json({ setupAvailable: true });
 const requests = [];
 globalThis.fetch = async url => { requests.push(url); return Response.json([]); };
 let tree;
 try {
  await act(async () => { tree = TestRenderer.create(React.createElement(Home)); });
  assert.equal(tree.root.findByType('a').props.href, '/setup?admin=1');
  assert.equal(tree.root.findByType('form').props.onSubmit, undefined);
  for (const id of ['media-title', 'entry-comment', 'user-name']) {
   assert.equal(tree.root.findByProps({ id }).props.disabled, true);
  }
  assert.equal(tree.root.findByType('button').props.disabled, true);
  assert.equal(tree.root.findAllByProps({ id: 'saved-search' }).length, 0);
  assert.deepEqual(requests, []);
 } finally {
  await act(async () => tree?.unmount());
  setupResponse = () => Response.json({ setupAvailable: false });
 }
});
