import { useEffect, useId, useRef } from 'react'

export function Welcome() {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const help = useRef<HTMLButtonElement>(null)
  const label = useId()

  function open() {
    if (dialog.current?.open === false) dialog.current.showModal()
    title.current?.focus({preventScroll:true})
  }

  useEffect(open,[])

  return <>
    <button ref={help} type="button" className="welcome-help" onClick={open}>Help</button>
    <dialog ref={dialog} className="welcome" aria-labelledby={label} onClose={()=>help.current?.focus()}>
      <div className="welcome-content">
        <h2 id={label} ref={title} tabIndex={-1}>Welcome to RackForge</h2>
        <p>Design modular rack mounts for wireless receivers. Preview the assembly, print parts to check fit, or export files for sheet metal and CNC review.</p>

        <p className="welcome-note"><strong>Prototype.</strong> Fit and export results can be wrong. Many profiles lack verified dimensions or mounting holes. Measure your rack, chassis and screws before making parts.</p>
        <p><strong>All-plastic builds require separate support.</strong> Use a rack shelf or other independent support that carries the receivers’ full weight. Printed adapters can bend, creep or break under load.</p>

        <h3>Get started</h3>
        <ol>
          <li>Pick a preset or start with <strong>Custom</strong>. Select your rack and receivers, or use a blanking panel beside one receiver.</li>
          <li>Review <strong>Fit checks</strong> and rotate the preview. Resolve blocking errors and check unverified dimensions against your equipment. Sheet metal ears are the default and use externally routed coax.</li>
          <li>Download a fit proof or metal review package. Use OpenSCAD for the full part geometry. A fabricator can review the formed STEP files and prepare a flat pattern for its tooling.</li>
        </ol>
      </div>

      <div className="welcome-actions">
        <a href="https://github.com/coolacid/rackforge" target="_blank" rel="noopener noreferrer">RackForge on GitHub <span className="micro">(new tab)</span></a>
        <form method="dialog"><button className="primary" type="submit">Start designing</button></form>
      </div>
    </dialog>
  </>
}
