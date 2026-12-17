import { expect,it,vi } from 'vitest';
import { makeMenu } from '../../../src/ui/menu.js';
import { loadSettings } from '../../../src/ui/settings.js';
import { STR } from '../../../src/ui/strings.js';

it('opens the journal, filters without revealing names and restores focus on return',()=>{
  const events={}, nodes={};
  const control={ focus:vi.fn(), closest:()=>null };
  const panel={
    dataset:{}, setAttribute(){},
    addEventListener(name,fn){ events[name]=fn; },
    querySelectorAll(sel){ return sel.includes(':is(button,input)') ? [control] : []; },
    querySelector(sel){ return nodes[sel] ??= { focus:vi.fn() }; },
  };
  vi.stubGlobal('document',{createElement:()=>panel,activeElement:control});
  vi.stubGlobal('addEventListener',(name,fn)=>{events[name]=fn;});
  try {
    const menu=makeMenu({appendChild(){}},{
      settings:loadSettings({getItem:()=>null}),version:'test',hasSave:()=>true,
      diary:()=>[{name:'Truta',caught:true,when:'day'},{name:'Dourado',caught:false,when:'night'}],
    });
    menu.open(false);
    expect(nodes['[data-action="play"] span'].textContent).toBe(STR.resume);
    const click=dataset=>events.click({target:{closest:()=>({dataset})}});
    click({action:'diary'});
    expect(nodes['.collection']).toMatchObject({value:1,max:2});
    const list=nodes['.diary'];
    expect(list.innerHTML).toContain('Truta');
    expect(list.innerHTML).not.toContain('Dourado');
    click({filter:'missing'});
    expect(list.innerHTML).toContain(STR.diaryUnknown);
    expect(list.innerHTML).not.toContain('Truta');
    click({filter:'caught'});
    expect(list.innerHTML).toContain('Truta');
    expect(list.innerHTML).not.toContain(STR.diaryUnknown);
    events.keydown({code:'Escape'});
    expect(panel.dataset.view).toBe('main');
    expect(nodes['[data-action="diary"]'].focus).toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
