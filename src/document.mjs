export function createDocument({ $, future, history, message, picks, render, state }) {
  function change(a) {
    future.length = 0
    history.push(state.pages)
    if (history.length > 50) history.shift()
    activate(a)
  }
  // A recovered draft replaces the entire workspace, including its history.
  function replaceWorkspace(pages) {
    history.length = 0
    future.length = 0
    activate(pages)
  }
  function activate(pages) {
    picks.clear()
    state.pages = pages
    state.pos = 0
    state.preview = false
    message()
    render()
  }
  function move(i, j) {
    if (i === j || j < 0 || j >= state.pages.length || i < 0) return
    let a = state.pages.slice()
    a.splice(j, 0, ...a.splice(i, 1))
    change(a)
  }
  function restore(from, to) {
    if (!from.length || state.busy) return
    to.push(state.pages)
    activate(from.pop())
  }
  $('undo').onclick = () => restore(history, future)
  $('redo').onclick = () => restore(future, history)

  return { change, move, replaceWorkspace }
}
