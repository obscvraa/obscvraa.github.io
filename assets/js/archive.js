/* Busca por título, descrição e tags; filtro único por tag e URL compartilhável. */
(() => {
  'use strict';
  const search = document.getElementById('post-search');
  const grid = document.getElementById('archive-grid');
  const count = document.getElementById('result-count');
  const empty = document.getElementById('no-results');
  const menu = document.getElementById('tag-menu');
  const clear = document.getElementById('clear-filters');
  const activeBox = document.getElementById('active-tag');
  const activeName = document.getElementById('active-tag-name');
  const clearTag = document.getElementById('clear-tag');
  if (![search,grid,count,empty,menu,clear,activeBox,activeName,clearTag].every(Boolean)) return;
  const normalize = value => String(value || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
    .replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const aliases = {reconnaissance:'recon', reconhecimento:'recon', reccon:'recon',
    ad:'active directory', privesc:'privilege escalation', escalacao:'privilege escalation',
    senhas:'passwords', senha:'passwords'};
  const canonical = value => { const key = normalize(value); return aliases[key] || key; };
  const cards = [...grid.querySelectorAll('.post-card')].map(node => ({
    node, tags:(node.dataset.tags || '').split('|').filter(Boolean).map(canonical),
    text:normalize(node.dataset.search + ' ' + node.textContent)
  }));
  const chips = [...menu.querySelectorAll('[data-tag]')];
  const params = new URLSearchParams(location.search);
  search.value = params.get('q') || '';
  let tag = canonical(params.get('tag'));
  function update() {
    const query = normalize(search.value);
    const words = (aliases[query] || query).split(' ').filter(Boolean);
    let visible = 0;
    for (const card of cards) {
      const match = (!tag || card.tags.includes(tag)) && words.every(word => card.text.includes(aliases[word] || word));
      card.node.hidden = !match;
      if (match) visible++;
    }
    count.textContent = visible + ' de ' + cards.length + ' registros';
    empty.hidden = visible !== 0 || !cards.length;
    activeBox.hidden = !tag;
    activeName.textContent = tag ? '#' + tag : '';
    clear.hidden = !tag && !search.value;
    for (const chip of chips) chip.setAttribute('aria-pressed', String(canonical(chip.dataset.tag) === tag));
    const url = new URL(location.href);
    for (const [key,value] of Object.entries({q:search.value.trim(),tag:tag.replace(/ /g,'-')})) {
      if (value) url.searchParams.set(key,value); else url.searchParams.delete(key);
    }
    for (const old of ['os','tool','tipo']) url.searchParams.delete(old);
    history.replaceState(null,'',url.pathname+url.search+url.hash);
  }
  search.addEventListener('input',update);
  for (const chip of chips) chip.addEventListener('click',() => {
    const selected = canonical(chip.dataset.tag); tag = tag === selected ? '' : selected;
    menu.open = false; menu.querySelector('summary').focus(); update();
  });
  clear.addEventListener('click',() => {search.value=''; tag=''; update(); search.focus();});
  clearTag.addEventListener('click',() => {tag=''; update(); search.focus();});
  document.addEventListener('keydown',event => {if(event.key==='Escape' && menu.open){menu.open=false;menu.querySelector('summary').focus();}});
  document.addEventListener('pointerdown',event => {if(menu.open && !menu.contains(event.target)) menu.open=false;});
  update();
})();
