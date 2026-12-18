import { useMemo, useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { adapterIds, customProfile, GENERATOR, rackEnvelope, rackSizeOf, threadHardware, sheetEar, outerWidths } from '../core/model.ts'
import type { AdapterId, Hole, Profile, Project, RackSize } from '../core/model.ts'
import { projectProblem, readProfile, readProject } from '../core/io.ts'
import { integralEar, plan, rackSlotTravel, wideEarThreshold } from '../core/geometry.ts'
import type { FastenerFit } from '../core/geometry.ts'
import { earSeat, metricCountersink, interconnect, screwLengthLabel, screwLengths, screwSizes, threadCallout } from '../core/fasteners.ts'
import type { ScrewThread } from '../core/fasteners.ts'
import { nativeAntenna } from '../core/antenna.ts'
import { createPreset, presetProfiles, presets } from '../core/presets.ts'
import { fitReceiverGeometry, selectReceiver, suggestBenchFit } from '../core/fit.ts'
import { coupons, hardwareList, makeZip, projectFiles, proofComponents } from '../core/export.ts'
import { billOfMaterials, bomCsv } from '../core/bom.ts'
import { cncReviewFiles } from '../core/cnc.ts'
import library from '../cad/rackforge.scad?raw'
import cncStepScript from '../cad/cnc-step.py?raw'
import cncRequirements from '../requirements-cnc.txt?raw'
import { Preview } from './Preview.tsx'
import { Welcome } from './Welcome.tsx'
import './style.css'

const otherProfiles = import.meta.glob<Profile>(
  ['../profiles/*.json','!../profiles/samson-ur7.json','!../profiles/shure-slxd4.json'],
  {eager:true,import:'default'},
)
const profiles = [...presetProfiles,...Object.values(otherProfiles)]
  .sort((a,b)=>a.manufacturer.localeCompare(b.manufacturer) || a.model.localeCompare(b.model))
const adapters: Record<AdapterId,string> = {outerLeft:'Left outer',innerLeft:'Left centre',innerRight:'Right centre',outerRight:'Right outer'}
const mm = (n: number) => `${n.toFixed(2).replace(/\.?0+$/,'')} mm`
const json = (value: unknown) => JSON.stringify(value,null,2)+'\n'


function download(name: string, data: string | Uint8Array, mime='text/plain') {
  const file = typeof data === 'string' ? data : Uint8Array.from(data).buffer
  const url = URL.createObjectURL(new Blob([file],{type:mime}))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function Numeric({label,value,onChange,nullable=false}: {label:string; value:number|null; onChange:(n:number|null)=>void; nullable?:boolean}) {
  return <label>{label}<input type="number" step="any" value={value ?? ''} placeholder={nullable ? 'Unknown' : undefined}
    onChange={e=>{
      if (!e.target.value && nullable) onChange(null)
      else if (Number.isFinite(e.target.valueAsNumber)) onChange(e.target.valueAsNumber)
    }}/></label>
}
function Select({label,value,onChange,options}: {label:string;value:string;onChange:(v:string)=>void;options:[string,string][]}) {
  return <label>{label}<select value={value} onChange={e=>onChange(e.target.value)}>
    {options.map(([key,title])=><option key={key} value={key}>{title}</option>)}
  </select></label>
}
const threadOptions: [string,string][] = (Object.keys(screwSizes) as ScrewThread[]).map(thread=>
  [thread,threadCallout(thread)+(thread==='M3' ? ' (default)' : '')])

function ScrewLength({label,fit,onChange}: {label:string;fit:FastenerFit;onChange:(length:number|undefined)=>void}) {
  const lengths = screwLengths(fit.thread)
  if (fit.selected !== undefined && !lengths.some(option=>option.mm===fit.selected)) {
    lengths.push({mm:fit.selected,label:screwLengthLabel(fit.thread,fit.selected)})
  }
  const automatic = fit.recommended === undefined ? 'Automatic · verify a custom length'
    : 'Automatic · '+screwLengthLabel(fit.thread,fit.recommended)
  return <Select label={label} value={fit.selected===undefined ? '' : String(fit.selected)}
    onChange={v=>onChange(v==='' ? undefined : Number(v))}
    options={ [['',automatic],...lengths.map(({mm,label}):[string,string]=>
      [String(mm),label+(mm<fit.minimum-1e-7 || mm>fit.maximum+1e-7 ? ' · outside fit' : '')])] }/>
}

function Toggle({children,checked,change,disabled=false}: {children:ReactNode;checked:boolean;change:(value:boolean)=>void;disabled?:boolean}) {
  return <label className="toggle"><input type="checkbox" checked={checked} disabled={disabled} onChange={e=>change(e.target.checked)}/>{children}</label>
}
function Settings({title,children}: {title:string;children:ReactNode}) {
  return <details className="settings"><summary>{title}</summary><div className="settings-content">{children}</div></details>
}
function App() {
  const [p,setProject] = useState(()=>createPreset('custom'))
  const [localProfiles,setLocalProfiles] = useState<Profile[]>([])
  const [notice,setNotice] = useState('')
  const [part,setPart] = useState('assembly.scad')
  const [coupon,setCoupon] = useState('coupon-0.35-male.scad')
  const [preset,setPreset] = useState('custom')
  const [autoFit,setAutoFit] = useState(true)
  const [customRack,setCustomRack] = useState(false)
  const rackSize = customRack ? 'custom' : rackSizeOf(p.rack)
  const sheet = p.fabrication==='sheet'
  const [leftOuter,rightOuter] = outerWidths(p)
  const separateEars = !sheet && (!integralEar(p,'left') || !integralEar(p,'right'))
  const loadedPreset = presets.find(item=>item.id===preset)
  const benchSuggestion = useMemo(()=>suggestBenchFit(p),[p])
  const problem = useMemo(()=>projectProblem(p),[p])
  const layout = useMemo(()=>plan(p),[p])
  const bom = useMemo(()=>billOfMaterials(p,layout),[p,layout])
  const couponFiles = useMemo(()=>coupons(library),[])
  const editable = (fn: (draft: Project) => void) => setProject(old=>{
    const draft=structuredClone(old)
    fn(draft)
    return draft
  })
  const field = (label:string,value:number,fn:(p:Project,v:number)=>void) =>
    <Numeric key={label} label={label} value={value} onChange={v=>v!==null && editable(draft=>fn(draft,v))}/>
  const configured = layout.canExport && !problem
  function action(fn:()=>void) {
    try { fn(); setNotice('') } catch (e) { setNotice(e instanceof Error ? e.message : String(e)) }
  }
  function choosePreset(value: string) {
    const selected = presets.find(item=>item.id===value)
    if (!selected) return
    setPreset(selected.id)
    setNotice('')
    setAutoFit(true)
    setCustomRack(false)
    setProject(createPreset(selected.id))
  }
  function chooseRackSize(value: RackSize | 'custom') {
    setCustomRack(value === 'custom')
    if (value === 'custom') return
    setPreset('custom')
    setProject(old=>{
      const next = {...old,rack:rackEnvelope(value)}
      return autoFit ? fitReceiverGeometry(next) : next
    })
  }
  function replaceReceiver(side: 'left'|'right', receiver: Profile | null) {
    setPreset('custom')
    setProject(old=>side === 'right' ? selectReceiver(old,'right',receiver,autoFit)
      : receiver ? selectReceiver(old,'left',receiver,autoFit) : old)
  }
  function refit() {
    setPreset('custom')
    setProject(fitReceiverGeometry)
  }
  async function importFile(event: ChangeEvent<HTMLInputElement>, target: 'project'|'left'|'right') {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      if (file.size > 250_000) throw new Error('Choose a JSON file under 250 KB.')
      const text = await file.text()
      if (target === 'project') {
        setProject(readProject(text))
        setPreset('imported')
        setAutoFit(false)
        setCustomRack(false)
      } else {
        const result = readProfile(text)
        setLocalProfiles(old=>[...old.filter(pr=>pr.id!==result.id || pr.revision!==result.revision),result])
        replaceReceiver(target,result)
      }
      setNotice(`Loaded ${file.name}.`)
    } catch (e) { setNotice(e instanceof Error ? e.message : String(e)) }
  }
  const partNames = ['assembly.scad','hardware.md','dimensions.md','bom.csv',...proofComponents(p,layout).map(item=>item.id+'.scad')]
  const selectedPart = partNames.includes(part) ? part : 'assembly.scad'
  function receiver(side: 'left'|'right') {
    const current = p[side]
    const all = [...profiles,...localProfiles]
    const profileKey = (pr: Profile) => pr.id+'@'+pr.revision
    const key = current ? profileKey(current) : 'blank'
    const items: [string,string][] = [...new Map(all.map(pr=>[profileKey(pr),[profileKey(pr),pr.manufacturer+' '+pr.model] as [string,string]])).values()]
    if (current && !items.some(([code])=>code===key)) items.push([key,current.manufacturer+' '+current.model])
    items.push(['custom','New custom receiver'])
    if (side==='right') items.unshift(['blank','Blanking panel'])
    function select(value: string) {
      const selected = value === 'blank' ? null : value === 'custom' ? customProfile()
        : [...all].reverse().find(pr=>profileKey(pr)===value) ?? customProfile()
      replaceReceiver(side,selected)
    }
    return <div className="receiver">
      <Select label={side==='left' ? 'Left receiver' : 'Right receiver'} options={items} value={key} onChange={select}/>
      {current && <p className="micro">{current.chassis.width} × {current.chassis.height} × {current.chassis.depth} mm · rev {current.revision} · {current.verification.synthetic ? 'synthetic' : current.verification.measured ? 'measured' : 'preliminary'}</p>}
      {current && <Select label={side==='left' ? 'Left antenna location' : 'Right antenna location'}
        value={p.antennaTargets?.[side] ?? nativeAntenna(current) ?? 'unknown'}
        options={[...(nativeAntenna(current) ? [] : [['unknown','Unknown'] as [string,string]]),
          ['front','Front'],['rear','Rear']]}
        onChange={v=>setProject(old=>{
          const antennaTargets = {...old.antennaTargets}
          if (v==='unknown' || v===nativeAntenna(old[side])) delete antennaTargets[side]
          else antennaTargets[side] = v as 'front'|'rear'
          const next = {...old,antennaTargets}
          return autoFit ? fitReceiverGeometry(next) : next
        })}/>}
      {layout.antennaRoutes?.filter(route=>route.side===side).map(route=><p key={route.side} className="micro">
        {route.channels === 0 ? 'Route the coax jumpers externally.' : route.channels === 2 ? 'One coax channel on each side.' : 'One coax channel assigned for relocation.'}
        {route.externalPanel ? ` Use a separate ${route.target} bulkhead panel.` : ` Uses the generated ${route.target} bulkhead openings.`}
      </p>)}
      <Settings title="Dimensions and profile JSON">
        {current && <>
          <div className="fields">
            {(['width','height','depth'] as const).map(k=><Numeric key={k} label={k+' (mm)'} value={current.chassis[k]} onChange={v=>{
              if (v===null) return
              setPreset('custom')
              setProject(old=>{
                const draft=structuredClone(old)
                const profile=draft[side]
                if (!profile) return old
                if (!profile.id.startsWith('custom-')) {
                  profile.id='custom-'+(profile.id.length>61 ? profile.id.slice(0,60).replace(/-$/,'') : profile.id)
                  profile.revision=1
                }
                profile.chassis[k]=v
                profile.verification={...customProfile().verification,synthetic:profile.verification.synthetic}
                profile.provenance='User edited envelope. Confirm mounting data and fit independently.'
                return autoFit ? fitReceiverGeometry(draft) : draft
              })
            }}/>)}
          </div>
          <button type="button" onClick={()=>download(current.id+'.json',json(current),'application/json')}>Save profile JSON</button>
          {current.sources.length>0 && <ul className="sources">{current.sources.map((src,i)=><li key={i}>
            <a href={src.url} target="_blank" rel="noreferrer">{src.title}</a></li>)}</ul>}
        </>}
        <label>Load profile JSON<input type="file" accept=".json,application/json" onChange={e=>void importFile(e,side)}/></label>
      </Settings>
    </div>
  }
  function adapterControls(key: AdapterId) {
    const a = p.adapters[key]
    const autoChannels = layout.parts.filter(part=>part.id.startsWith(key+'-cable-')).length-a.channels.length
    const leftSide = key === 'outerLeft' || key === 'innerRight'
    const device = key.endsWith('Left') ? p.left : p.right ?? p.left
    const suggested = device.cableChannelZ?.[leftSide ? 'left' : 'right']
    const safeEdge = p.print.wall + p.channel.width / 2 + 0.7
    const defaultZ = [safeEdge,p.adapterHeight-safeEdge]
    const update = (index:number,change:(h:Hole)=>void) => editable(draft=>change(draft.adapters[key].holes[index]))
    return <Settings key={key} title={adapters[key]+' adapter'}>
      {autoChannels > 0 && <p className="micro">Antenna relocation adds {autoChannels} {autoChannels===1 ? 'channel' : 'channels'} here.</p>}
      <div className="fields">
        <Select label="Mounting mode" value={a.mode} onChange={v=>editable(draft=>{draft.adapters[key].mode=v as typeof a.mode})}
          options={ [['blank','Solid drillable blank'],['custom','Custom hole pattern'],['profile','Device profile pattern']] }/>
        {!sheet && <><Select label="RG316 channels" value={String(a.channels.length)} onChange={v=>editable(draft=>{
          draft.adapters[key].channels=Array.from({length:Number(v)},(_,i)=>a.channels[i] ?? suggested?.[i] ?? Number(defaultZ[i].toFixed(2)))
        })} options={ [['0','None'],['1','One'],['2','Two']] }/>
        {a.channels.length > 0 && <Select label="Channel heights from" value={a.channelSource ?? 'manual'}
          onChange={v=>editable(draft=>{draft.adapters[key].channelSource=v as 'manual'|'profile'})}
          options={ [['manual','Enter heights manually'],['profile','Use device profile offsets']] }/>}
        {a.channelSource !== 'profile' && a.channels.map((z,i)=>field(`Channel ${i+1} height (mm)`,z,(draft,v)=>{draft.adapters[key].channels[i]=v}))}
        {a.channelSource === 'profile' && a.channels.length > 0 &&
          <p className="micro">{suggested?.length ? `Profile heights: ${suggested.slice(0,a.channels.length).map(mm).join(', ')}` : 'This device side has no recorded channel heights.'}</p>}</>}
      </div>
      <Toggle checked={!!a.countersink} change={v=>editable(draft=>{
        if (v) draft.adapters[key].countersink={...metricCountersink}
        else delete draft.adapters[key].countersink
      })}>Countersink chassis screw holes</Toggle>
      {a.countersink && <div className="fields">
        <Select label="Flat-head included angle" value={String(a.countersink.angle)} options={ [['90','90° metric'],['82','82° inch']] }
          onChange={v=>editable(d=>{if (d.adapters[key].countersink) d.adapters[key].countersink.angle=v==='82' ? 82 : 90})}/>
        {field('Flat-head diameter (mm)',a.countersink.diameter,(d,v)=>{
          if (d.adapters[key].countersink) d.adapters[key].countersink.diameter=v
        })}
        <p className="micro">Match the actual screw drawing. This applies to each hole on this adapter.</p>
      </div>}
      {!sheet && key.startsWith('outer') && <Toggle checked={a.reinforced} change={v=>editable(draft=>{draft.adapters[key].reinforced=v})}>Recess web between known screw pads</Toggle>}
      {a.mode==='custom' && <>
        <p className="micro">Measure Y rearward from the device front and Z up from the chassis bottom.</p>
        {a.holes.map((hole,i)=><fieldset key={i}><legend>Hole {i+1}</legend><div className="fields">
          {(['u','z','diameter'] as const).map(k=><Numeric key={k} label={({u:'Y distance',z:'Z height',diameter:'Clearance diameter'})[k]+' (mm)'}
            value={hole[k]} onChange={n=>n!==null && update(i,item=>{item[k]=n})}/>)}
          <label>Chassis thread<input value={hole.thread ?? ''} placeholder="Unknown" onChange={e=>update(i,item=>{item.thread=e.target.value || null})}/></label>
          <Numeric label="Max insertion (mm)" nullable value={hole.maxInsertion} onChange={v=>update(i,item=>{item.maxInsertion=v})}/>
          {!a.countersink && !(sheet && key.startsWith('outer')) && <><Toggle checked={!!hole.head} change={v=>update(i,item=>{item.head=v ? {diameter:6,depth:2} : null})}>Add head recess</Toggle>
          {hole.head && <>
            <Numeric label="Head diameter (mm)" value={hole.head.diameter} onChange={v=>v!==null && update(i,item=>{if (item.head) item.head.diameter=v})}/>
            <Numeric label="Head recess depth (mm)" value={hole.head.depth} onChange={v=>v!==null && update(i,item=>{if (item.head) item.head.depth=v})}/>
          </>}</>}
        </div><button type="button" onClick={()=>editable(draft=>{draft.adapters[key].holes.splice(i,1)})}>Remove hole</button></fieldset>)}
        <button type="button" disabled={a.holes.length>=32} onClick={()=>editable(draft=>{
          draft.adapters[key].holes.push({u:25,z:9,diameter:3.4,thread:null,maxInsertion:null,head:null})
        })}>Add mounting hole</button>
      </>}
    </Settings>
  }
  return <>
    <header className="mast"><div><span className="brand-mark" aria-hidden="true">▰</span><h1>RackForge</h1><span className="tag">v{GENERATOR} prototype</span><Welcome/></div>
      <p>Design modular rack adapters, print a fit proof, and prepare sheet metal and CNC parts for fabrication review.</p></header>
    <main>
      <aside className="card configuration">
        <h2>Configuration</h2>
        <Select label="Load preset" value={preset} onChange={choosePreset}
          options={[...presets.map((item): [string,string]=>[item.id,item.label]),
            ...(preset==='imported' ? [['imported','Imported project'] as [string,string]] : [])]}/>
        {loadedPreset && preset !== 'custom' && <p className="micro">{loadedPreset.description}</p>}
        {receiver('left')}{receiver('right')}
        <Select label="Adapter design" value={p.fabrication ?? 'proof'}
          options={ [['cnc','Integrated CNC brackets'],['sheet','Sheet metal outer ears'],['proof','Separate ears (legacy proof)']] }
          onChange={v=>setProject(old=>{
            const next = {...old,fabrication:v as Project['fabrication']}
            return autoFit ? fitReceiverGeometry(next) : next
          })}/>
        <Toggle checked={autoFit} change={v=>{
          setAutoFit(v)
          if (v) refit()
        }}>Auto fit adapters when receivers change</Toggle>
        <button type="button" onClick={refit}>Fit adapters to current rack</button>
        <Settings title="Rack envelope">
          <Select label="Rack size" value={rackSize} onChange={v=>chooseRackSize(v as RackSize | 'custom')}
            options={ [['19-inch','19-inch · 1U'],['10-inch','10-inch compact · 1U'],['custom','Custom']] }/>
          {rackSize === '10-inch' && <p className="micro">Compact rack dimensions are estimates. Measure the rail spacing and clear width of your rack.</p>}
          <div className="fields">
            {([
              ['panelWidth','Front panel width'],['railSpacing','Rail spacing'],['usableWidth','Usable chassis width'],
              ['unitHeight','Usable rack height'],['panelHeight','Rack flange height'],['railHoleSpacing','Vertical hole spacing'],
              ['railHoleDiameter','Rail hole diameter'],['installX','Width clearance budget'],['installZ','Height clearance budget'],
            ] as const).map(([key,label])=>field(label+' (mm)',p.rack[key],(d,v)=>{d.rack[key]=v}))}
            {field('Rack slot left/right travel (mm)',rackSlotTravel(p.rack),(d,v)=>{d.rack.railSlotTravel=v})}
            <Numeric label="Rack depth (mm)" nullable value={p.rack.depth} onChange={v=>editable(d=>{d.rack.depth=v})}/>
            {field('Horizontal offset (mm)',p.offsetX,(d,v)=>{d.offsetX=v})}
            {field('Device setback (mm)',p.frontSetback,(d,v)=>{d.frontSetback=v})}
          </div>
        </Settings>
        <Settings title="Connector and rack ears">
          <div className="fields">
            {!sheet && <>{field('Left outer thickness (mm)',p.leftOuter,(d,v)=>{d.leftOuter=v})}
            {field('Right outer thickness (mm)',p.rightOuter,(d,v)=>{d.rightOuter=v})}</>}
            {sheet && <>
              {field('Sheet thickness (mm)',sheetEar(p).thickness,(d,v)=>{d.sheet={...sheetEar(d),thickness:v}})}
              {field('Inside bend radius (mm)',sheetEar(p).radius,(d,v)=>{d.sheet={...sheetEar(d),radius:v}})}
              {field('Chassis screw projection (mm)',sheetEar(p).screwProjection,(d,v)=>{d.sheet={...sheetEar(d),screwProjection:v}})}
              <p className="micro">The sheet ears bolt to the receiver sides. The width budget includes screw heads. Route coax jumpers externally.</p>
            </>}
            {p.right && field('Centre assembly width (mm)',p.centreWidth,(d,v)=>{d.centreWidth=v})}
            {p.right && field('Dovetail fit (mm)',p.tolerance,(d,v)=>{d.tolerance=v})}
            {field('Adapter height (mm)',p.adapterHeight,(d,v)=>{d.adapterHeight=v})}
            {(['leftEar','rightEar'] as const).map((key,index)=><fieldset key={key}>
              <legend>{key==='leftEar'?'Left ear':p.right?'Right ear':'Blanking panel'}</legend>
              {!sheet && <><Select label="Construction" value={p[key].kind} onChange={v=>setProject(old=>{
                const next = {...old,[key]:{...old[key],kind:v as 'printed'|'metal'}}
                return autoFit ? fitReceiverGeometry(next) : next
              })}
                options={ [['printed',p.fabrication==='cnc' ? 'Generated CNC ear' : 'Printed part'],['metal','Reuse separate metal ear']] }/>
              {p.fabrication==='cnc' && p[key].kind==='printed' && <>
                <Select label={index===0 ? 'Left ear attachment' : 'Right ear attachment'} value={p[key].attachment ?? 'auto'}
                  options={ [['auto','Automatic'],['screwed','Screwed together'],['integral','One piece']] }
                  onChange={v=>setProject(old=>{
                    const next = {...old,[key]:{...old[key],attachment:v as Project['leftEar']['attachment']}}
                    return autoFit ? fitReceiverGeometry(next) : next
                  })}/>
                <p className="micro">{mm(layout.earWidths[index])} wide. {integralEar(p,index===0 ? 'left' : 'right') ? 'One piece' : 'Screwed together'}.
                  Automatic uses separate ears at {mm(wideEarThreshold)} or wider.</p>
              </>}
              {field('Flange thickness (mm)',p[key].thickness,(d,v)=>{d[key].thickness=v})}</>}
              <Toggle checked={p[key].frontBnc} change={v=>editable(d=>{d[key].frontBnc=v})}
                disabled={!p[key].frontBnc && !layout.frontBncAvailable[index]}>Front BNC port</Toggle>
              {!layout.frontBncAvailable[index] && <p className="micro">BNC body or flange does not clear the current panel.</p>}
            </fieldset>)}
          </div>
        </Settings>
        {(separateEars || p.right) && <Settings title="Joining screws">
          <p className="micro">For RackForge parts. Rack fasteners match your rails. Receiver screws match your device.</p>
          <div className="fields">
            {separateEars && <fieldset>
              <legend>Separate rack ears to adapters</legend>
              <Select label="Ear thread" value={p.hardware.thread} options={threadOptions} onChange={v=>setProject(old=>{
                const hardware = {...threadHardware(v as ScrewThread),retention:old.hardware.retention,headStyle:old.hardware.headStyle}
                if (hardware.headStyle==='countersunk') hardware.headDiameter=screwSizes[hardware.thread].flatHead
                const next = {...old,hardware}
                return autoFit ? fitReceiverGeometry(next) : next
              })}/>
              <Select label="Ear screw head" value={p.hardware.headStyle ?? 'socket'} onChange={v=>setProject(old=>{
                const headStyle = v==='countersunk' ? 'countersunk' as const : 'socket' as const
                const spec = screwSizes[old.hardware.thread]
                const next = {...old,hardware:{...old.hardware,headStyle,headDiameter:headStyle==='countersunk' ? spec.flatHead : spec.head}}
                return autoFit ? fitReceiverGeometry(next) : next
              })} options={ [['socket','Socket head · flat bearing face'],['countersunk','Flush flat head · beveled']] }/>
              {layout.joiningScrews.ear && <ScrewLength label={p.hardware.headStyle==='countersunk' ? 'Ear screw overall length' : 'Ear screw length under head'}
                fit={layout.joiningScrews.ear} onChange={v=>editable(d=>{if (v===undefined) delete d.hardware.length; else d.hardware.length=v})}/>}
              {p.hardware.headStyle==='countersunk' && <p className="micro">{earSeat(p.hardware).angle}° included angle. Verify against the chosen screw drawing.</p>}
              {p.fabrication==='cnc' && <p className="micro">The CNC adapter receives a blind tapped hole. The retention options below apply to the plastic proof.</p>}
              <Select label="Ear retention" value={p.hardware.retention} onChange={v=>editable(d=>{d.hardware.retention=v as Project['hardware']['retention']})}
                options={ [['captive','Side-loaded hex nut'],['insert','Heat set insert'],['metal','Custom metal hardware pilot']] }/>
              {([
                ['clearance','Screw clearance'],['nutAF','Nut across flats'],['nutDepth','Nut thickness'],['headDiameter','Head diameter'],
                ['headDepth','Head recess depth'],['insertDiameter','Insert bore diameter'],['insertDepth','Insert seat depth'],
              ] as const).filter(([key])=>key!=='headDepth' || p.hardware.headStyle!=='countersunk')
                .map(([key,label])=>field(label+' (mm)',p.hardware[key],(d,v)=>{d.hardware[key]=v}))}
              <Select label="Nut rotation" value={String(p.hardware.nutAngle)} onChange={v=>editable(d=>{d.hardware.nutAngle=v==='30'?30:0})} options={ [['0','0°'],['30','30°']] }/>
            </fieldset>}
            {p.right && (['centre','rear'] as const).map(kind=>{
              const name = kind==='centre' ? 'Centre lock' : 'Rear plate'
              const fit = layout.joiningScrews[kind]
              if (!fit) return null
              return <fieldset key={kind}>
                <legend>{name}</legend>
                <Select label={name+' thread'} value={fit.thread} options={threadOptions} onChange={v=>setProject(old=>{
                  const next = {...old,fasteners:{...old.fasteners,[kind]:{thread:v as ScrewThread}}}
                  return autoFit ? fitReceiverGeometry(next) : next
                })}/>
                <ScrewLength label={name+' screw length under head'} fit={fit} onChange={v=>editable(d=>{
                  d.fasteners = {...d.fasteners,[kind]:{thread:interconnect(d,kind).thread,...(v===undefined ? {} : {length:v})}}
                })}/>
                <p className="micro">Socket head with matching washers and nuts.</p>
              </fieldset>
            })}
          </div>
        </Settings>}
        {adapterIds.filter(key=>p.right || !key.startsWith('inner')).map(adapterControls)}
        <Settings title="Rear bracket and RF clearances">
          {!p.rear.enabled && layout.parts.some(part=>part.id==='rear-bracket') &&
            <p className="micro">Antenna relocation adds a compact carrier and a removable BNC mounting plate.</p>}
          <Toggle checked={p.rear.enabled} change={v=>editable(d=>{d.rear.enabled=v})}>Add rear joining bracket</Toggle>
          <div className="fields">
            {p.rear.enabled && <>
              <Select label="Rear BNC openings" value={String(p.rear.ports)} onChange={v=>editable(d=>{d.rear.ports=Number(v) as Project['rear']['ports']})}
                options={ [['0','None'],['1','One'],['2','Two'],['3','Three'],['4','Four']] }/>
              {field('Rear setback (mm)',p.rear.setback,(d,v)=>{d.rear.setback=v})}
              {field('Rear carrier wall (mm)',p.rear.thickness,(d,v)=>{d.rear.thickness=v})}
              <Toggle checked={p.rear.strainRelief} change={v=>editable(d=>{d.rear.strainRelief=v})}>Add strap slots</Toggle>
            </>}
            {field('Rear BNC plate thickness (mm)',p.rear.panelThickness ?? 2.5,(d,v)=>{d.rear.panelThickness=v})}
            {field('Rear BNC wrench clearance (diameter, mm)',p.bnc.rearToolDiameter ?? 24,(d,v)=>{d.bnc.rearToolDiameter=v})}
            {field('Rear BNC plug clearance (depth per face, mm)',p.bnc.rearPlugDepth ?? 20,(d,v)=>{d.bnc.rearPlugDepth=v})}
            <Toggle checked={p.bnc.rearDoubleFlat ?? false} disabled={p.bnc.flat===null} change={v=>editable(d=>{d.bnc.rearDoubleFlat=v})}>Two opposing flats on rear BNC cutouts</Toggle>
            {field('BNC cutout diameter (mm)',p.bnc.diameter,(d,v)=>{d.bnc.diameter=v})}
            <Numeric label="BNC flat from center (mm)" value={p.bnc.flat} nullable onChange={v=>editable(d=>{d.bnc.flat=v;if (v===null) delete d.bnc.rearDoubleFlat})}/>
            {field('BNC body clearance (mm)',p.bnc.bodyDiameter,(d,v)=>{d.bnc.bodyDiameter=v})}
            {field('BNC max panel (mm)',p.bnc.maxPanel,(d,v)=>{d.bnc.maxPanel=v})}
            {!sheet && <>{field('Channel width (mm)',p.channel.width,(d,v)=>{d.channel.width=v})}
            {field('Channel depth (mm)',p.channel.depth,(d,v)=>{d.channel.depth=v})}
            {field('Coax diameter (mm)',p.channel.diameter,(d,v)=>{d.channel.diameter=v})}</>}
            {field('Cable bend target (mm)',p.channel.bendRadius,(d,v)=>{d.channel.bendRadius=v})}
          </div>
          <p className="micro">RF-DT1 occupies the centre BNC barrel space. Use a wide rack ear or a separate RF panel.</p>
        </Settings>
        <Settings title="Plastic fit proof settings">
          <div className="fields">
            <Select label="Material" value={p.print.material} onChange={v=>editable(d=>{d.print.material=v as Project['print']['material']})}
              options={ [['PETG','PETG'],['ASA','ASA'],['nylon','Nylon']] }/>
            {field('Nozzle (mm)',p.print.nozzle,(d,v)=>{d.print.nozzle=v})}
            {field('Minimum wall (mm)',p.print.wall,(d,v)=>{d.print.wall=v})}
          </div>
        </Settings>
        <Toggle checked={p.experimental} change={v=>editable(d=>{d.experimental=v})}>Allow exports for unverified fit proofs and CNC review</Toggle>
        <label>Load project JSON<input type="file" accept=".json,application/json" onChange={e=>void importFile(e,'project')}/></label>
      </aside>
      <div className="results">
        <Preview layout={layout}/>
        <section className="card">
          <div className="section-title"><h2>Fit checks</h2><span className={configured?'status ready':'status invalid'}>
            {configured ? layout.issues.some(i=>i.severity==='unverified') ? 'Prototype export available' : 'Export available' : 'Manufacturing export blocked'}</span></div>
          <dl className="metrics">
            <div><dt>Assembly / usable width</dt><dd>{mm(layout.occupied)} / {mm(p.rack.usableWidth)}</dd></div>
            <div><dt>Remaining width</dt><dd>{mm(layout.remaining)}</dd></div>
            <div><dt>Margin after installation clearance</dt><dd>{mm(2 * Math.min(layout.leftClear,layout.rightClear) - p.rack.installX)}</dd></div>
            <div><dt>Chassis / rack height</dt><dd>{mm(layout.height)} / {mm(p.rack.unitHeight)}</dd></div>
            <div><dt>Left / centre / right hardware</dt><dd>{mm(leftOuter)} / {mm(p.right?p.centreWidth:0)} / {mm(rightOuter)}</dd></div>
            <div><dt>Left / right ear width</dt><dd>{layout.earWidths.map(mm).join(' / ')}</dd></div>
            <div><dt>Left / right side clearance</dt><dd>{mm(layout.leftClear)} / {mm(layout.rightClear)}</dd></div>
          </dl>
          {benchSuggestion && !problem && <div className="issue warning">
            <p>This configuration needs more room for the selected brackets and routing. The bench layout uses a {mm(benchSuggestion.rack.panelWidth)} front panel and {mm(benchSuggestion.rack.usableWidth)} usable width.</p>
            <button type="button" onClick={()=>{
              setProject(benchSuggestion)
              setPreset('custom')
            }}>Use wider bench layout</button>
          </div>}
          {problem && <p role="alert" className="issue error">{problem}</p>}
          <ul className="issues">{[...layout.issues].sort((a,b)=>['error','warning','unverified'].indexOf(a.severity)-['error','warning','unverified'].indexOf(b.severity))
            .map((issue,i)=><li className={'issue '+issue.severity} key={i}><strong>{issue.severity}</strong> {issue.message}</li>)}</ul>
        </section>
        <section className="card">
          <div className="section-title">
            <h2>Bill of materials</h2>
            <button type="button" disabled={!!problem} onClick={()=>download('bom.csv',bomCsv(bom),'text/csv;charset=utf-8')}>Download BOM CSV</button>
          </div>
          {!configured && <p className="issue warning">Planning list. Resolve fit checks before ordering.</p>}
          <details className="settings">
            <summary>View parts and fasteners</summary>
            <div className="bom-table">
              <table>
                <thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Specification</th><th scope="col">Notes</th></tr></thead>
                <tbody>{bom.map(({item,quantity,specification,notes},i)=><tr key={i}>
                  <th scope="row">{item}</th><td>{quantity ?? 'Verify'}</td><td>{specification}</td><td>{notes}</td>
                </tr>)}</tbody>
              </table>
            </div>
          </details>
        </section>
        <section className="card exports">
          <h2>Plastic fit proof</h2>
          <p className="issue warning"><strong>All-plastic builds require separate support.</strong> Use a rack shelf or other independent support that carries the receivers’ full weight. Printed adapters can bend, creep or break under load.</p>
          <div className="export-actions">
            <button type="button" disabled={!configured} onClick={()=>action(()=>download('rackforge-fit-proof.zip',makeZip(projectFiles(p,library)),'application/zip'))}>Download fit proof package</button>
            <button type="button" onClick={()=>download('project.json',json(p),'application/json')}>Save project JSON</button>
          </div>
          <div className="export-row">
            <Select label="Individual file" value={selectedPart} onChange={setPart} options={partNames.map(name=>[name,name])}/>
            <button type="button" disabled={!configured} onClick={()=>action(()=>download(selectedPart,projectFiles(p,library)[selectedPart]))}>Download file</button>
          </div>
          <div className="export-row">
            <Select label="RF-DT1 coupon" value={coupon} onChange={setCoupon} options={Object.keys(couponFiles).map(name=>[name,name])}/>
            <button type="button" onClick={()=>download(coupon,couponFiles[coupon])}>Download coupon</button>
            <button type="button" onClick={()=>download('rackforge-coupons.zip',makeZip(couponFiles),'application/zip')}>All coupons</button>
          </div>
          <details><summary>Hardware and assembly notes</summary><pre>{hardwareList(p,layout)}</pre></details>
          <p className="micro">Open a component SCAD in OpenSCAD, render it, then export STL.</p>
          {notice && <p role="status" className="issue">{notice}</p>}
        </section>
        <section className="card exports">
          <h2>{sheet ? 'Sheet metal and CNC review' : 'CNC machining review'}</h2>
          <p>{sheet ? 'Export formed STEP for the sheet ears and separate solids for the centre hardware. The shop develops the flat pattern to match its tooling.' : 'Prepare a metal version after checking fit. The STEP exporter combines each generated rack ear and outer adapter into one bracket. If you reuse an existing ear, its separate adapter retains tap pilots for the attachment screws.'}</p>
          <div className="export-actions">
            <button type="button" className="primary" disabled={!configured}
              onClick={()=>action(()=>download(sheet ? 'rackforge-sheet-metal-review.zip' : 'rackforge-cnc-review.zip',makeZip(cncReviewFiles(p,library,cncStepScript,cncRequirements)),'application/zip'))}>{sheet ? 'Download sheet metal review package' : 'Download CNC review package'}</button>
          </div>
          <p className="micro">Generate the STEP solids locally using the package instructions. Submit individual STEP files with approved drawings to your machining service after measuring the hardware and getting a shop review.</p>
          {!configured && <p className="micro">Resolve blocking fit checks to enable CNC review exports.</p>}
        </section>
      </div>
    </main>
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
