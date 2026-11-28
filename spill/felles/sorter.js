// Listen man drar i på mobilen (fra Rangeringshatten). Piltastene virker også.
const { ref, nextTick } = Vue;
export const Sorter = {
  props: { order: Array, items: Array, label: String },
  emits: ['move'],
  template: `
    <ol class="sorter" :class="{ settling, dragging: !!drag }" ref="list" :aria-label="label">
      <li v-for="(item, pos) in order" :key="item" class="sort-row" :class="{ lifted: drag && drag.from === pos }"
          :style="rowStyle(pos)" tabindex="0" :data-pos="pos" @pointerdown="down($event, pos)" @keydown="key($event, pos)">
        <b>{{ pos + 1 }}</b><span>{{ items[item] }}</span><i aria-hidden="true"></i>
      </li>
    </ol>`,
  setup(props, { emit }) {
    const list = ref(null), drag = ref(null), settling = ref(false);
    function rowStyle(pos) {
      const d = drag.value;
      if (!d) return null;
      if (pos === d.from) return { transform: `translateY(${d.dy}px)` };
      if (d.from < d.to && pos > d.from && pos <= d.to) return { transform: `translateY(${-d.h}px)` };
      if (d.from > d.to && pos >= d.to && pos < d.from) return { transform: `translateY(${d.h}px)` };
      return null;
    }
    function down(e, pos) {
      if (e.button > 0 || drag.value) return;
      const rows = list.value.children, row = e.currentTarget;
      const h = rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top;
      drag.value = { from: pos, to: pos, dy: 0, h, y: e.clientY, id: e.pointerId };
      try { row.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
      const mv = (ev) => {
        const d = drag.value;
        if (!d || ev.pointerId !== d.id) return;
        d.dy = ev.clientY - d.y;
        d.to = Math.max(0, Math.min(props.order.length - 1, d.from + Math.round(d.dy / d.h)));
      };
      const up = (ev) => {
        const d = drag.value;
        if (d && ev.pointerId !== d.id) return;
        row.removeEventListener('pointermove', mv);
        row.removeEventListener('pointerup', up);
        row.removeEventListener('pointercancel', up);
        if (!d) return;
        settling.value = true;
        drag.value = null;
        if (ev.type === 'pointerup' && d.to !== d.from) emit('move', d.from, d.to);
        requestAnimationFrame(() => requestAnimationFrame(() => { settling.value = false; }));
      };
      row.addEventListener('pointermove', mv);
      row.addEventListener('pointerup', up);
      row.addEventListener('pointercancel', up);
      e.preventDefault();
    }
    function key(e, pos) {
      const to = e.key === 'ArrowUp' ? pos - 1 : e.key === 'ArrowDown' ? pos + 1 : -1;
      if (to < 0 || to >= props.order.length) return;
      e.preventDefault();
      emit('move', pos, to);
      nextTick(() => { const el = list.value && list.value.querySelector(`[data-pos="${to}"]`); if (el) el.focus(); });
    }
    return { list, drag, settling, rowStyle, down, key };
  }
};
