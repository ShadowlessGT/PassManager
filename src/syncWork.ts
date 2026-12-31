/** Run a bounded number of operations. Wait for in-flight work on failure so a
 * retry cannot race outstanding writes from the previous attempt. */
export async function syncWorkers<T>(items:readonly T[],work:(item:T)=>Promise<void>,concurrency=6):Promise<void> {
  if(!Number.isInteger(concurrency)||concurrency<1)throw Error('SYNC_WORKER_INVALID');
  let cursor=0,failed=false,failure:unknown;
  const worker=async()=>{
    while(!failed && cursor<items.length) {
      const item=items[cursor++];
      try {await work(item);} catch(error){if(!failed){failed=true;failure=error;}}
    }
  };
  await Promise.all(Array.from({length:Math.min(concurrency,items.length)},worker));
  if(failed)throw failure;
}
