import { useState } from 'react';
import {useBackLayer} from './backNavigation';
import type { FormEvent } from 'react';
import { BriefcaseBusiness, Car, Folder, Gamepad2, GraduationCap, Heart, Home, Plus, ShoppingBag, Trash2, Wallet, Wifi, X, Pencil } from 'lucide-react';
import type { VaultCategory, VaultEntry } from './types';
import { CATEGORY_COLORS, CATEGORY_ICONS, makeCategory } from './categories';
import { SORT_OPTIONS,sortVaultCategories } from './vaultSorting';
import type {SortMode} from './vaultSorting';
type Props = {
  categories: VaultCategory[];
  entries: VaultEntry[];
  simple?: boolean;
  sort:SortMode;
  columns:1|2|3;
  onSortChange:(mode:SortMode)=>void;
  onColumnsChange:(count:1|2|3)=>void;
  onOpen: (name: string) => void;
  onSave: (category: VaultCategory, oldId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};
const icons = {
  folder: Folder, home: Home, briefcase: BriefcaseBusiness, wallet: Wallet,
  'shopping-bag': ShoppingBag, heart: Heart, wifi: Wifi, 'gamepad-2': Gamepad2,
  car: Car, 'graduation-cap': GraduationCap
};
export function CategoryIcon({category, size=22}:{category:VaultCategory;size?:number}) {
  const Icon = icons[category.icon as keyof typeof icons] || Folder;
  return <Icon size={size}/>;
}
export default function CategoryManager({categories, entries, onOpen,onSave,onDelete,simple=false,
  sort,columns,onSortChange,onColumnsChange}:Props){
  const [editing,setEditing] = useState<VaultCategory|null>(null);
  const [newCategory,setNewCategory]=useState(false);
  const [name,setName]=useState('');
  const [color,setColor]=useState<string>(CATEGORY_COLORS[0]);
  const [icon,setIcon]=useState('folder');
  const [busy,setBusy]=useState(false);
  const [customize,setCustomize]=useState(false);
  const [error,setError]=useState('');
  const [parentId,setParentId]=useState('');
  const [layout,setLayout]=useState<'tiles'|'list'>(()=> {
    try {return window.localStorage.getItem('parola.category-layout-v1') === 'list' ? 'list' : 'tiles';}
    catch {return 'tiles';}
  });
  useBackLayer(()=>{if(!busy){setEditing(null);setNewCategory(false);}},Boolean(newCategory||editing),20);
  const setCategoryLayout=(next:'tiles'|'list')=>{
    setLayout(next);
    try {window.localStorage.setItem('parola.category-layout-v1',next);} catch { /* presentation only */ }
  };
  function edit(category?:VaultCategory){
    setEditing(category ?? null);setNewCategory(!category);
    setCustomize(!simple);
    setName(category?.name??'');setColor(category?.color??CATEGORY_COLORS[0]);
    setIcon(category?.icon??'folder');setParentId(category?.parentId??'');setError('');
  }
  async function save(event:FormEvent){
    event.preventDefault();setError('');setBusy(true);
    try {await onSave({ ...makeCategory(name,icon,color),id:editing?.id??crypto.randomUUID(),
        createdAt:editing?.createdAt??Date.now(),parentId:parentId||undefined },editing?.id);
      setEditing(null);setNewCategory(false);
    }catch(reason){setError((reason as Error).message||'Kategorie konnte nicht gespeichert werden.');}
    finally{setBusy(false);}
  }
  return <div className="category-manager">
    <div className="category-manager-intro">
      <div><h2>Meine Kategorien</h2><p>Ordne deine Einträge übersichtlich. Eine Kategorie ist kein eigener Passwort-Eintrag.</p></div>
      <button type="button" className="secondary-btn" onClick={()=>edit()}><Plus size={17}/> Kategorie erstellen</button>
    </div>
    <div className="category-layout-switch" role="group" aria-label="Kategorieansicht">
      <button type="button" aria-pressed={layout==='tiles'} className={layout==='tiles'?'active':''} onClick={()=>setCategoryLayout('tiles')}>Kacheln</button>
      <button type="button" aria-pressed={layout==='list'} className={layout==='list'?'active':''} onClick={()=>setCategoryLayout('list')}>Liste</button>
    </div>
    <div className="category-view-options">
      <label className="category-sort-control">Sortierung
        <select aria-label="Kategorien sortieren" value={sort} onChange={e=>onSortChange(e.target.value as SortMode)}>
          {SORT_OPTIONS.map(option=><option value={option.value} key={option.value}>{option.label}</option>)}
        </select>
      </label>
      {layout==='tiles' && <fieldset className="category-columns-control">
        <legend>Spalten</legend>
        {[1,2,3].map(count=><button type="button" key={count} className={columns===count?'active':''}
          aria-pressed={columns===count} aria-label={count+' Kategorien nebeneinander'}
          onClick={()=>onColumnsChange(count as 1|2|3)}>{count}</button>)}
      </fieldset>}
    </div>
    <div className={'collection-grid category-layout-'+layout+' category-cols-'+columns}>
      {categories.length===0 && <div className="empty-state"><Folder size={32}/><h3>Keine Kategorien</h3><p>Erstelle einen Ordner – danach kannst du Einträge hinzufügen.</p></div>}
      {sortVaultCategories(categories,entries,sort).map(category=>{
        const count=entries.filter(item=>item.categories.some(name=>name.toLocaleLowerCase('de')===category.name.toLocaleLowerCase('de'))).length;
        return <div className="category-manager-card" key={category.id} style={{backgroundColor:layout==='tiles'?category.color+'25':undefined,borderColor:layout==='tiles'?category.color+'70':undefined}}>
          <button type="button" className="category-view-btn" onClick={()=>onOpen(category.name)} aria-label={'Kategorie '+category.name+' öffnen'}>
            <span className="category-large-icon" style={{backgroundColor:category.color+'30',color:category.color}}><CategoryIcon category={category}/></span>
            <strong>{category.name}</strong><small>{count} {count===1?'Eintrag':'Einträge'}{category.parentId ? ' · Unterordner von '+(categories.find(x=>x.id===category.parentId)?.name??'Unbekannt') : ''}</small>
          </button>
          <button type="button" className="category-edit-btn icon-btn" onClick={()=>edit(category)} aria-label={category.name+' bearbeiten'}><Pencil size={17}/></button>
        </div>;
      })}
    </div>
    {(newCategory||editing)&&<div className="overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget){setEditing(null);setNewCategory(false);}}}>
      <section className="sheet category-edit-sheet" role="dialog" aria-modal="true" aria-label={editing?'Kategorie bearbeiten':'Kategorie erstellen'}>
        <header className="sheet-header"><Folder size={20}/><h2>{editing?'Kategorie bearbeiten':'Neue Kategorie'}</h2>
          <button type="button" className="icon-btn" aria-label="Schließen" onClick={()=>{setEditing(null);setNewCategory(false);}}><X size={19}/></button></header>
        <form className="editor-form" onSubmit={e=>void save(e)}>
          <label>Kategoriename<input autoFocus maxLength={70} placeholder="z. B. Zuhause" value={name} onChange={e=>setName(e.target.value)}/></label>
          <label>Übergeordneter Ordner (optional)
            <select value={parentId} onChange={e=>setParentId(e.target.value)}>
              <option value="">Kein übergeordneter Ordner</option>
              {categories.filter(category=>category.id!==editing?.id).map(category=>
                <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          {simple && <button type="button" className="quick-optional-action"  onClick={()=>setCustomize(previous=>!previous)}
            aria-expanded={customize}>{customize ? 'Weniger anzeigen' : 'Farbe und Symbol auswählen (freiwillig)'}</button>}
          {customize && <>
          <div className="field-label">Symbol wählen</div><div className="category-icons">
            {CATEGORY_ICONS.map(choice=>{
              const Icon=icons[choice.value as keyof typeof icons];return <button type="button" title={choice.label} aria-label={choice.label} aria-pressed={icon===choice.value}
                className={icon===choice.value?'chosen':''} key={choice.value} onClick={()=>setIcon(choice.value)}><Icon size={21}/></button>;
            })}
          </div>
          <div className="field-label">Farbe wählen</div><div className="category-colors">
            {CATEGORY_COLORS.map(value=><button type="button" key={value} className={color===value?'selected':''}
              style={{backgroundColor:value}} aria-label={'Farbe '+value} aria-pressed={color===value} onClick={()=>setColor(value)}>
              {color===value&&<span><Folder size={16}/></span>}
            </button>)}
          </div>
          <label className="category-custom-color">Eigene Farbe auswählen
            <input type="color" value={color} aria-label="Eigene Kategorienfarbe" onChange={e=>setColor(e.target.value)} />
          </label>
          </>}
          {error&&<p className="error-box" role="alert">{error}</p>}
          <div className="sheet-actions">
            {editing&&<button className="danger-btn" type="button" disabled={busy} onClick={()=>{
              if(!window.confirm('Kategorie "'+editing.name+'" entfernen? Zugehörige Einträge bleiben erhalten.'))return;
              setBusy(true);void onDelete(editing.id).then(()=>{setEditing(null);setNewCategory(false);})
                .catch(()=>setError('Löschen fehlgeschlagen.')).finally(()=>setBusy(false));
            }}><Trash2 size={15}/> Löschen</button>}
            <button className="primary-btn" type="submit" disabled={busy||!name.trim()}>Kategorie speichern</button>
          </div>
        </form>
      </section>
    </div>}
  </div>;
}
