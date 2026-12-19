import { randomUUID } from 'node:crypto'

export function MarketFields({ action, fields = {}, requestKey = false }: {
  action: string; fields?: Record<string,string>; requestKey?: boolean
}) {
  return <><input type="hidden" name="action" value={action}/>
    {Object.entries(fields).map(([name,value]) => <input key={name} type="hidden" name={name} value={value}/>)}
    {requestKey && <input type="hidden" name="key" value={randomUUID()}/>}
  </>
}
