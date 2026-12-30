import { createElement, Children, useState, useRef, useEffect, useLayoutEffect } from 'react';
import { jsxs, Fragment, jsx } from 'react/jsx-runtime';
import { FONT_SECONDARY, BORDER_L2, BG_LAYER_2, LABEL_PRIMARY } from './tokens.js';
import { createPortal } from 'react-dom';


    // 4.0：下拉选项使用宿主浮层语义；键盘选择与焦点返回均由组件管理。
    function Select({ children, triggerLabel, wrapOptions, value, onChange, disabled, style, className, listClassName, ...props }) {
      const options = Children.toArray(children).filter(Boolean);
      const [open, setOpen] = useState(false);
      const trigger = useRef(null);
      const menu = useRef(null);
      const [rect, setRect] = useState(null);
      const selected = options.find(option => String(option.props.value) === String(value));
      const close = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }); };
      const toggle = () => { setRect(trigger.current.getBoundingClientRect()); setOpen(!open); };
      useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
      useLayoutEffect(() => {
        if (!open) return;
        const outside = event => {
          if (!trigger.current?.contains(event.target) && !menu.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener('pointerdown', outside);
        const reposition = event => { if (event.target !== menu.current) setOpen(false); };
        window.addEventListener('resize', reposition);
        window.addEventListener('scroll', reposition, true);
        const active = menu.current?.querySelector('[aria-selected="true"]') || menu.current?.querySelector('[role="option"]');
        active?.focus({ preventScroll: true });
        if (wrapOptions && active && menu.current) menu.current.scrollTop = Math.max(0,active.offsetTop - 8);
        if (menu.current) {
          const menuRect = menu.current.getBoundingClientRect();
          if (wrapOptions) {
            const bottom = window.innerHeight - 8;
            const top = rect.bottom + 4 + menuRect.height <= bottom
              ? rect.bottom + 4 : Math.max(8, rect.top - menuRect.height - 4);
            menu.current.style.top = top+'px';
            menu.current.style.maxHeight = Math.max(48,Math.min(240,bottom-top))+'px';
          }
          if (menuRect.right > window.innerWidth - 8) {
            menu.current.style.left = `${Math.max(8, window.innerWidth - menuRect.width - 8)}px`;
          }
        }
        return () => {
          document.removeEventListener('pointerdown', outside);
          window.removeEventListener('resize', reposition);
          window.removeEventListener('scroll', reposition, true);
        };
      }, [open]);
      return jsxs(Fragment, { children: [
        jsxs('button', { ...props, type: 'button', disabled, ref: trigger, className,
          'aria-haspopup': 'listbox', 'aria-expanded': open,
          style: { fontSize: FONT_SECONDARY, lineHeight: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderRadius: 12, height: 36, paddingLeft: 12, paddingRight: 10, textAlign: 'left', cursor: disabled ? 'default' : 'pointer', ...style },
          onClick: toggle,
          onKeyDown: event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            if (!event.repeat) toggle();
          },
          children: [
            jsx('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: triggerLabel ?? selected?.props.children ?? value }),
            jsx('span', {
              'aria-hidden': true,
              style: { width: 16, height: 16, flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', opacity: 0.72 },
              children: jsx('svg', {
                width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6,
                children: jsx('path', { d: 'M4 6l4 4 4-4', strokeLinecap: 'round', strokeLinejoin: 'round' }),
              }),
            }),
          ],
        }),
        open && rect ? createPortal(jsx('div', { ref: menu, className: listClassName, role: 'listbox', 'aria-label': props['aria-label'] || '选择选项',
          style: { fontSize: style?.fontSize ?? FONT_SECONDARY, lineHeight: '20px', fontFamily: 'inherit', position: 'fixed', left: rect.left, top: Math.min(rect.bottom + 4, window.innerHeight - Math.min(240, options.length * 36 + 8) - 8), minWidth: rect.width, width: 'max-content', maxWidth: Math.max(rect.width, Math.min(360, (window.innerWidth || 1024) - 16)), maxHeight: 240, overflowY: 'auto', padding: 4, boxSizing: 'border-box', borderRadius: 12, border: '0.5px solid ' + BORDER_L2, background: BG_LAYER_2, color: LABEL_PRIMARY, boxShadow: '0 4px 16px #00000020', zIndex: 2147483646 },
          onKeyDown: event => {
            if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); close(); }
            if (event.key === 'Tab') setOpen(false);
            if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
              event.preventDefault();
              const rows = [...menu.current.querySelectorAll('[role="option"]:not(:disabled)')];
              const at = rows.indexOf(document.activeElement);
              rows[event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 : (at + (event.key === 'ArrowUp' ? -1 : 1) + rows.length) % rows.length]?.focus();
            }
          },
          children: options.map(option => createElement('button', { key: option.key, type: 'button', role: 'option', className: 'wsp7k_selectOption', disabled: option.props.disabled,
            title: option.props.title,
            'aria-selected': String(option.props.value) === String(value),
            style: { display: 'block', width: '100%', minHeight: 32, border: 0, borderRadius: 12, padding: '4px 10px', textAlign: 'left', font: 'inherit', color: 'inherit', whiteSpace: wrapOptions ? 'normal' : 'nowrap', overflowWrap: 'anywhere', overflow: 'hidden', textOverflow: 'ellipsis', background: String(option.props.value) === String(value) ? 'var(--dsw-alias-interactive-bg-active, #0000000f)' : 'transparent' },
            onClick: () => { onChange?.({ target: { value: String(option.props.value) } }); close(); }, children: option.props.children,
          })),
        }), document.body) : null,
      ] });
    }

export { Select };
