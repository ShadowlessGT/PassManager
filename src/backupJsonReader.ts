type Frame =
  | {kind:'object';value:Record<string,unknown>;state:'firstKey'|'key'|'colon'|'value'|'comma';key?:string}
  | {kind:'array';value:unknown[];state:'firstValue'|'value'|'comma'};

/** Incremental JSON reader. Only individual strings and the resulting vault
 * are retained, never a second complete JSON representation. */
export class BackupJsonReader {
  private stack:Frame[]=[];
  private root:unknown;
  private done=false;
  private mode:'normal'|'string'|'escape'|'scalar'='normal';
  private pieces:string[]=[];
  private scalar='';
  private fail():never {throw Error('Ungültiges Sicherungs-JSON.');}
  private value(v:unknown){
    const f=this.stack.at(-1);
    if(!f){if(this.done)this.fail();this.root=v;this.done=true;return;}
    if(f.kind==='array'){
      if(f.state!=='firstValue'&&f.state!=='value')this.fail();
      f.value.push(v);f.state='comma';
    }else{
      if(f.state!=='value'||f.key===undefined)this.fail();
      Object.defineProperty(f.value,f.key,{value:v,writable:true,enumerable:true,configurable:true});
      f.key=undefined;f.state='comma';
    }
  }
  private string(v:string){
    const f=this.stack.at(-1);
    if(f?.kind==='object'&&(f.state==='firstKey'||f.state==='key')){
      f.key=v;f.state='colon';
    }else this.value(v);
  }
  private punctuation(c:string){
    const f=this.stack.at(-1);
    if(c==='{'||c==='['){
      if(this.stack.length>=128)this.fail();
      if(c==='{'){const value:Record<string,unknown>={};this.value(value);this.stack.push({kind:'object',value,state:'firstKey'});}
      else{const value:unknown[]=[];this.value(value);this.stack.push({kind:'array',value,state:'firstValue'});}
    }else if(c==='}'||c===']'){
      if(!f|| (c==='}' ? f.kind!=='object'||!['firstKey','comma'].includes(f.state)
        : f.kind!=='array'||!['firstValue','comma'].includes(f.state)))this.fail();
      this.stack.pop();
    }else if(c===':'){
      if(f?.kind!=='object'||f.state!=='colon')this.fail();f.state='value';
    }else{
      if(!f||f.state!=='comma')this.fail();f.state=f.kind==='object'?'key':'value';
    }
  }
  private finishScalar(){
    try{const v:unknown=JSON.parse(this.scalar);
      if(typeof v==='object'&&v!==null || typeof v==='string')this.fail();
      this.value(v);
    }catch{this.fail();}
    this.scalar='';this.mode='normal';
  }
  feed(text:string){
    const special=/["\\\u0000-\u001f]/g;
    for(let i=0;i<text.length;){
      const c=text[i];
      if(this.mode==='string'){
        special.lastIndex=i;const match=special.exec(text);
        const end=match?match.index:text.length;
        if(end>i)this.pieces.push(text.slice(i,end));
        i=end;if(!match)break;
        if(text[i]==='"'){
          let v:string;try{v=JSON.parse('"'+this.pieces.join('')+'"') as string;}catch{this.fail();}
          this.pieces=[];this.mode='normal';this.string(v);i++;
        }else if(text[i]==='\\'){this.pieces.push('\\');this.mode='escape';i++;}
        else this.fail();
      }else if(this.mode==='escape'){
        this.pieces.push(c);this.mode='string';i++;
      }else if(this.mode==='scalar'){
        if(/[\s,\]}:]/.test(c)){this.finishScalar();}
        else{this.scalar+=c;if(this.scalar.length>128)this.fail();i++;}
      }else if(/\s/.test(c)){i++;}
      else if(c==='"'){this.mode='string';this.pieces=[];i++;}
      else if('{}[]:,'.includes(c)){this.punctuation(c);i++;}
      else{this.mode='scalar';this.scalar='';}
    }
  }
  finish():unknown{
    if(this.mode==='scalar')this.finishScalar();
    if(this.mode!=='normal'||this.stack.length||!this.done)this.fail();
    return this.root;
  }
}
