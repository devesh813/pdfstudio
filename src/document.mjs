export function createDocument({ $, future, history, message, picks, render, state }) {
  function change(a) {
    future.length = 0
    picks.clear()
    history.push(state.pages)
    if (history.length > 50) history.shift()
    state.pages = a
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
    state.pages = from.pop()
    picks.clear()
    state.pos = 0
    state.preview = false
    message()
    render()
  }
  $('undo').onclick = () => restore(history, future)
  $('redo').onclick = () => restore(future, history)

  return { change, move }
}
