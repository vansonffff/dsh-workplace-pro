import { LABEL_PRIMARY, HOVER_BG, BRAND, LABEL_TERTIARY, BORDER_L2, WARN, BORDER_L4, BG_LAYER_3, LABEL_SECONDARY, BG_LAYER_1, BG_LAYER_2, ERROR, FONT_SECONDARY, token } from './tokens.js';


    // ── stylesheet ──────────────────────────────────────────────────────────
    //
    // Injected the way the platform injects its own: one `<style>` carrying a
    // `data-plugin-css` identity, added once. A real stylesheet is not a
    // preference here — the tab strip's hover colour, its active underline and
    // its focus ring are `:hover`, `::after` and `:focus-visible`, none of which
    // an inline `style` object can express.
    //
    // The rules are transcribed from the platform's own Settings components
    // (`ui-settings-plugins`: `PluginsSettingsSection.module.css` for the tab
    // strip and the section frame, `PluginCard.module.css` for the card), with
    // only the class prefix changed. Copying them rather than approximating them
    // is what makes this page stop looking like a guest in its own Settings.
    const CSS_OWNER = 'dsh-workplace-pro/section.css';
    const C = {
      section: 'wsp7k_section',
      sectionDialog: 'wsp7k_sectionDialog',
      head: 'wsp7k_head',
      heading: 'wsp7k_heading',
      card: 'wsp7k_card',
      cardHead: 'wsp7k_cardHead',
      cardTitle: 'wsp7k_cardTitle',
      cardNote: 'wsp7k_cardNote',
      promptPresets: 'wsp7k_promptPresets',
      promptPresetFields: 'wsp7k_promptPresetFields',
      promptPresetActions: 'wsp7k_promptPresetActions',
      cardBody: 'wsp7k_cardBody',
      badge: 'wsp7k_badge',
      hint: 'wsp7k_hint',
      notice: 'wsp7k_notice',
      noticeWarn: 'wsp7k_noticeWarn',
      noticeError: 'wsp7k_noticeError',
      noticeOk: 'wsp7k_noticeOk',
      noticeNeutral: 'wsp7k_noticeNeutral',
      footer: 'wsp7k_footer',
      discard: 'wsp7k_discard',
      save: 'wsp7k_save',
      control: 'wsp7k_control',
      empty: 'wsp7k_empty',
      pickHead: 'wsp7k_pickHead',
      pickText: 'wsp7k_pickText',
      pickRow: 'wsp7k_pickRow',
      pickLabel: 'wsp7k_pickLabel',
      pickTitle: 'wsp7k_pickTitle',
      pickPath: 'wsp7k_pickPath',
      pickList: 'wsp7k_pickList',
      pickItem: 'wsp7k_pickItem',
      chevron: 'wsp7k_chevron',
      // The section tab strip, and the panel it swaps.
      tabs: 'wsp7k_tabs',
      tab: 'wsp7k_tab',
      tabDot: 'wsp7k_tabDot',
      panelBox: 'wsp7k_panelBox',
      // The skills tab: a two-column grid that fills the tab's height.
      cardGrow: 'wsp7k_cardGrow',
      cardBodyGrow: 'wsp7k_cardBodyGrow',
      gridCell: 'wsp7k_gridCell',
      skillList: 'wsp7k_skillList',
      searchRow: 'wsp7k_searchRow',
      // The availability switch.
      switchBtn: 'wsp7k_switch',
      // The subagents tab: single-column cards, because the official list-of-cards
      // layout is a column and because a Subagent carries a description that a
      // 261px column cannot hold.
      subCard: 'wsp7k_subCard',
      subTop: 'wsp7k_subTop',
      subName: 'wsp7k_subName',
      subKey: 'wsp7k_subKey',
      subRoute: 'wsp7k_subRoute',
      subBottom: 'wsp7k_subBottom',
      subDesc: 'wsp7k_subDesc',
      subActions: 'wsp7k_subActions',
      // The platform's own settings-field layout: label above the control, a
      // hairline between fields. Read off `fields.module.css`, not invented.
      fieldStack: 'wsp7k_fieldStack',
      fieldStackLabel: 'wsp7k_fieldStackLabel',
      fieldStackHint: 'wsp7k_fieldStackHint',
      fieldRow: 'wsp7k_fieldRow',
      routeRow: 'wsp7k_routeRow',
      // The editor modal. Its metrics come from the platform's own settings panel
      // (`VOzbGW_panel` uses bg-layer-2 + `--dsw-elevation-prominent`), which is the
      // modal language this dialog is nested inside.
      modalBackdrop: 'wsp7k_modalBackdrop',
      modalPanel: 'wsp7k_modalPanel',
      modalTitle: 'wsp7k_modalTitle',
    };

    const SECTION_CSS = [
      // The section is a floor-height column so the tab panel can fill it. Without
      // a floor the skills list collapses to its content and we are back to a hard
      // `max-height` guess. `min-height` rather than `height`: content taller than
      // the floor (the first tab) still grows and lets the dialog scroll, instead
      // of being clipped.
      `.${C.section}{display:flex;flex-direction:column;gap:16px;max-width:760px;min-height:min(78vh,700px);` +
        `color:${LABEL_PRIMARY}}`,
      // Dialog mode (`fixedWorkspaceId`): the manage dialog owns the viewport
      // height, so the settings-page min-height must not force the body tall.
      `.${C.sectionDialog}{min-height:0;container-type:inline-size}`,
      `.${C.head}{display:flex;align-items:flex-start;gap:8px;flex-wrap:wrap}`,
      `.${C.heading}{margin:0;font-size:18px;font-weight:600}`,
      // ── the workspace picker, in the header ───────────────────────────────
      //
      // The top-left of the panel *is* the Workspace's identity, so it is also the
      // control that changes it — rather than a heading that names the Workspace
      // plus a separate block that switches it. With tabs below, the other panels
      // no longer repeat the name, so this has to stay visible on every tab.
      `.${C.pickHead}{appearance:none;font:inherit;color:inherit;text-align:left;cursor:pointer;background:0 0;` +
        `border:0;border-radius:12px;padding:4px 8px;margin:-4px -8px;flex:1 1 auto;min-width:0;` +
        `display:flex;align-items:flex-start;gap:8px}`,
      `.${C.pickHead}:hover{background:${HOVER_BG}}`,
      `.${C.pickHead}:focus-visible{outline:2px solid ${BRAND};outline-offset:2px}`,
      `.${C.pickText}{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}`,
      `.${C.pickRow}{display:flex;align-items:center;gap:8px;min-width:0}`,
      `.${C.pickLabel}{color:${LABEL_TERTIARY};font-size:13px;line-height:1.5;flex:none}`,
      `.${C.pickTitle}{color:${LABEL_PRIMARY};font-size:14px;font-weight:500;line-height:22px;overflow-wrap:anywhere}`,
      `.${C.pickPath}{color:${LABEL_TERTIARY};font-size:12px;line-height:1.5;overflow-wrap:anywhere}`,
      // The indicator is a text glyph (U+25BE), not the platform's SVG, so it has
      // to be sized explicitly: left to inherit, a triangle renders at the body
      // size and reads as a speck rather than as an affordance. The colour stays
      // tertiary, which is what the platform's own card chevron uses.
      `.${C.chevron}{color:${LABEL_TERTIARY};font-size:17px;line-height:1;flex:none;transition:transform .16s}`,
      `.${C.chevron}[data-open=true]{transform:rotate(180deg)}`,
      // `flex-basis:100%` inside the wrapping header row puts the list on its own
      // line, under the trigger, without a second row element to keep in sync.
      `.${C.pickList}{border:.5px solid ${BORDER_L2};border-radius:12px;padding:6px;flex-basis:100%;` +
        `display:flex;flex-direction:column;gap:2px;max-height:300px;overflow-y:auto}`,
      `.${C.pickItem}{appearance:none;width:100%;font:inherit;text-align:left;cursor:pointer;background:0 0;border:0;` +
        `border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:2px;color:inherit}`,
      `.${C.pickItem}:hover{background:${HOVER_BG}}`,
      `.${C.pickItem}[data-active=true]{background:color-mix(in srgb, ${BRAND} 10%, transparent)}`,
      `.${C.pickItem}:focus-visible{outline:2px solid ${BRAND};outline-offset:-2px}`,
      // ── the section tabs ─────────────────────────────────────────────────
      //
      // Transcribed from the platform's own settings tabs
      // (`PluginsSettingsSection.module.css`), only the class prefix changed.
      `.${C.tabs}{border-bottom:.5px solid ${BORDER_L2};align-items:flex-end;gap:24px;display:flex;flex:none}`,
      `.${C.tab}{color:${LABEL_TERTIARY};font:inherit;cursor:pointer;background:0 0;border:0;position:relative;` +
        `padding:7px 1px 9px;font-size:13px;line-height:20px;display:flex;align-items:center;gap:8px}`,
      `.${C.tab}:hover,.${C.tab}[data-active=true]{color:${LABEL_PRIMARY}}`,
      `.${C.tab}[data-active=true]::after,.${C.tab}:focus-visible::after{background:${BRAND};content:"";` +
        `border-radius:2px 2px 0 0;height:2px;position:absolute;bottom:-1px;left:0;right:0}`,
      `.${C.tab}:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px;` +
        `color:${LABEL_PRIMARY};border-radius:2px}`,
      // A dot rather than a label: the staged draft lives on the first tab, and a
      // user reading the skills tab must still be able to tell something is staged.
      // The tab carries the words in its `aria-label`, since a coloured dot says
      // nothing to a screen reader.
      `.${C.tabDot}{width:6px;height:6px;border-radius:50%;background:${WARN};flex:none}`,
      `.${C.panelBox}{flex:1;min-height:0;display:flex;flex-direction:column;gap:16px}`,
      // ── the skills tab ───────────────────────────────────────────────────
      //
      // `auto-fill` rather than a hard `repeat(2, …)`: the dialog is not a fixed
      // width, and 320px is the narrowest column that still fits the longest real
      // Skill name (`prc-legal-research-securities-compliance`, 41 chars) beside
      // its switch. Below that the grid falls back to one column by itself, which
      // is the honest degradation — two columns that wrap every long name are worse
      // than one column that does not.
      `.${C.searchRow}{display:flex;align-items:center;gap:8px;flex:none}`,
      // Two columns, because with end-truncation a column only needs ~240px — the
      // measured panel is 531px, and 320px columns could never fit two of them.
      // `auto-fill` still governs: below ~490px it falls back to one column rather
      // than truncating names to nothing.
      // `align-content:start` is load-bearing. Grid's default (`normal`, which
      // behaves as `stretch`) spreads the auto rows across the whole container, so
      // a short list rendered its five rows on an 80px pitch instead of 34 — the
      // cards drifted apart exactly when there were few of them, and the layout
      // changed character with the size of the catalog.
      `.${C.skillList}{flex:1;min-height:180px;overflow-y:auto;display:grid;` +
        `grid-template-columns:repeat(auto-fill,minmax(240px,1fr));column-gap:8px;row-gap:8px;` +
        `align-items:start;align-content:start}`,
      // One line per row, as a bordered card. The name is the only flexible item,
      // so everything else keeps its size and the name truncates — the trade the
      // two-column layout costs, and the reason the state chip shrank to the one
      // word that is not already carried by the dot's colour.
      `.${C.gridCell}{min-width:0;display:flex;align-items:center;gap:8px;padding:8px;` +
        `border:.5px solid ${BORDER_L4};border-radius:12px;background:${BG_LAYER_3}}`,
      `.${C.gridCell}:hover{border-color:var(--dsw-alias-label-dimmed, ${LABEL_TERTIARY})}`,
      // ── the availability switch ──────────────────────────────────────────
      //
      // Three things have to be distinguishable at a glance: on, off, and
      // *not-touchable* (a bundled Skill). Off is a solid ring; not-touchable is a
      // washed-out one — so "I turned this off" and "this is not mine to turn off"
      // do not look the same.
      `.${C.switchBtn}{appearance:none;flex:none;width:16px;height:16px;padding:0;margin:3px 0 0;` +
        `border-radius:50%;border:1.5px solid ${LABEL_SECONDARY};background:0 0;cursor:pointer;` +
        `transition:background .16s,border-color .16s}`,
      // 4.0: availability uses neutral shape plus the readable state label.
      `.${C.switchBtn}[aria-checked=true]{border-color:${BRAND};background:${BRAND}}`,
      `.${C.switchBtn}:hover:not(:disabled){box-shadow:0 0 0 3px ${HOVER_BG}}`,
      `.${C.switchBtn}:focus-visible{outline:2px solid ${BRAND};outline-offset:2px}`,
      // Grey, not coloured: a bundled Skill's state is not something the user set,
      // and colouring it would invite a click that cannot do anything.
      `.${C.switchBtn}:disabled{cursor:not-allowed;opacity:.4;border-color:${LABEL_TERTIARY};background:0 0}`,
      `.${C.switchBtn}:disabled[aria-checked=true]{background:${LABEL_TERTIARY}}`,
      `.wsp7k_toggleSwitch{position:relative;width:32px;height:20px;margin:0;border:0;border-radius:999px;background:${LABEL_TERTIARY}}`,
      `.wsp7k_toggleSwitch::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:${BG_LAYER_1};transition:transform .16s}`,
      `.wsp7k_toggleSwitch[aria-checked=true]::after{transform:translateX(12px)}`,

      // ── the subagents tab ────────────────────────────────────────────────
      //
      // One card per Subagent, in a column. The official settings list is a column
      // of cards (`PluginCard`'s `.cards{flex-direction:column;gap:8px}`), and a
      // Subagent carries a description that the skills grid's 261px column cannot
      // hold — so this tab does not copy the skills grid.
      `.${C.subCard}{border:.5px solid ${BORDER_L4};background:${BG_LAYER_3};border-radius:12px;` +
        `padding:12px;display:flex;flex-direction:column;gap:8px}`,
      `.${C.subTop}{display:flex;align-items:center;gap:8px;min-width:0}`,
      // 15px/600 with line-height 1.4 is the platform's own card `.name`.
      `.${C.subName}{flex:0 1 auto;min-width:0;font-size:14px;font-weight:500;line-height:22px;` +
        `color:${LABEL_PRIMARY};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
      // Monospace because the key is an identifier — it is what the model passes to
      // `workspace_subagent`, so it has to read as one rather than as prose.
      `.${C.subKey}{flex:0 1 auto;min-width:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;` +
        `font-size:12px;line-height:1.5;color:${LABEL_TERTIARY};background:${BG_LAYER_2};` +
        `border-radius:12px;padding:1px 6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
      `.${C.subRoute}{margin-left:auto;flex:none;font-size:12px;line-height:1.5;color:${LABEL_TERTIARY};white-space:nowrap}`,
      `.${C.subBottom}{display:flex;align-items:center;gap:8px;min-width:0}`,
      // The platform's card `.description`: 13px, tertiary, line-height 1.5.
      `.${C.subDesc}{flex:1 1 auto;min-width:0;font-size:14px;line-height:20px;color:${LABEL_SECONDARY};` +
        `overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
      `.${C.subActions}{flex:none;display:flex;align-items:center;gap:8px}`,
      // The platform's secondary button, at the size this row can afford.
      `.${C.subActions} button{appearance:none;font:inherit;font-size:12px;line-height:1.5;cursor:pointer;` +
        `background:0 0;border:1px solid ${BORDER_L2};border-radius:12px;padding:3px 10px;color:${LABEL_SECONDARY}}`,
      `.${C.subActions} button:hover:not(:disabled){color:${LABEL_PRIMARY};` +
        `border-color:var(--dsw-alias-label-dimmed, ${LABEL_TERTIARY})}`,
      `.${C.subActions} button:disabled{opacity:.4;cursor:default}`,
      `.${C.subActions} button:focus-visible{outline:2px solid ${BRAND};outline-offset:1px}`,
      // ── the editor dialog's fields ───────────────────────────────────────
      //
      // Transcribed from the platform's `fields.module.css`: the label sits above
      // its control, and consecutive fields are separated by a hairline. The old
      // 132px left-hand label column is not a layout the platform uses, and it spent
      // a quarter of the dialog on labels.
      // One rhythm for the whole dialog: every group carries 10px above and below,
      // so every boundary between two of them is 20px with the hairline down the
      // middle, and the label sits 6px above its control. 10px rather than the
      // platform's 12px because at 12px this six-field form measured 694px in a
      // 681px panel and had to scroll; see the footer rule.
      `.${C.fieldStack}{display:flex;flex-direction:column;gap:8px;padding:8px 0}`,
      // The hairline belongs to "a group that follows another one", not to
      // "a fieldStack that follows a fieldStack": the first group here is the
      // name/key `.fieldRow`, so the route group under it matched nothing and was
      // the one group in the dialog with no separator. Selecting on the panel's
      // children instead covers every ordering.
      `.${C.modalPanel}>*+.${C.fieldStack},.${C.modalPanel}>*+.${C.fieldRow}{border-top:.5px solid ${BORDER_L2}}`,
      // `flex:none`, and it matters more than it looks. This was `flex:1`, carried
      // over from the old 132px left-hand label column where growing along the row
      // is what you want. Stacked above the control, the flex axis is vertical, so
      // `flex:1` (`flex-basis:0`) makes the label swallow the column's leftover
      // height: in the name/key row the key column also holds a hint, so the name
      // label grew to 43.5px against the key label's 19.5px and pushed its input
      // 24px below the key input. Two fields on one line, visibly out of line.
      `.${C.fieldStackLabel}{min-width:0;flex:none;color:${LABEL_PRIMARY};font-size:13px;font-weight:500;line-height:1.5}`,
      // `text-wrap:pretty` so a hint that has to wrap does not leave one short word on
      // the second line — the key hint's "的。" was doing exactly that and made the
      // name/key row 18px taller than its neighbour for no information.
      `.${C.fieldStackHint}{color:${LABEL_TERTIARY};margin:0;font-size:12px;line-height:1.5;` +
        `text-wrap:pretty}`,
      // Two fields side by side (name / key), three for the route. `minmax(0,1fr)`
      // rather than `1fr`: a grid track's automatic minimum is its content, so a
      // long model id would otherwise push the row wider than the dialog.
      // `padding:12px 0` on the row itself as well as on `.fieldStack`, because a
      // row is a field group too. Every vertical boundary in this dialog is then
      // the same 24px (12px out + 12px in) with the hairline in the middle of it:
      // the title, the five groups and the footer all sit on one rhythm.
      `.${C.fieldRow}{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:8px 0}`,
      `.${C.routeRow}{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}`,
      // Inside a row the fields keep no vertical padding of their own: the row is
      // one field group, so it owns the 12px and the hairline above it. These
      // nested stacks cannot match the panel-child separator rule above, so unlike
      // the old `.fieldStack+` version they need no `border-top:0` rescue.
      `.${C.fieldRow} > .${C.fieldStack},.${C.routeRow} > .${C.fieldStack}{padding:0}`,
      // Controls share the row evenly instead of the fixed 180–320px band that was
      // sized for a one-field-per-line form.
      `.${C.fieldStack} select,.${C.fieldStack} input{min-width:0;max-width:none;width:100%}`,
      // The switch carries `margin-top:3px` so it sits optically centred in a list
      // row. Stacked under a label it is a control like any other, so it has to
      // start where one starts: measured 9px below its label against the 6px that
      // every input, select and textarea in this dialog uses.
      `.${C.fieldStack} .${C.switchBtn}{margin-top:0}`,
      `.${C.modalBackdrop}{position:fixed;inset:0;background:var(--dsw-alias-bg-mask-1,#00000066);` +
        // Above the manage dialog's overlay (z-index 2147483000 in styles.ts):
        // the subagent editor and the injection preview open on top of it now
        // that these panels live inside that dialog.
        `display:flex;align-items:center;justify-content:center;z-index:2147483100;padding:24px}`,
      // `max-height:100%` resolves against the backdrop's padding box, so the panel
      // can never outgrow the window — and because the Settings dialog it is nested
      // in is `overflow:hidden`, it can never be clipped by that either.
      //
      // `box-sizing:border-box` is what makes that true. `max-height` applies to the
      // content box, so with the default `content-box` the panel's own 36px of
      // padding sat *outside* the limit: measured against a 681px padding box the
      // panel laid out at 717px and came within 6px of the viewport edge instead of
      // the 24px the backdrop asks for. Measured with a 2000px child: 717px tall,
      // 6px from the top. With border-box the same child clamps to 681px, 24px.
      `.${C.modalPanel}{box-sizing:border-box;width:100%;max-width:640px;max-height:100%;overflow-y:auto;` +
        `background:${BG_LAYER_2};border-radius:12px;` +
        `box-shadow:var(--dsw-elevation-prominent,0 12px 40px #00000033);padding:16px 16px 0;` +
        `display:flex;flex-direction:column}`,
      // Six fields, two of them textareas, on one rhythm: this form is tall enough
      // to run out of a 729px window, and the panel scrolls when it does. The
      // buttons are the one part that must not scroll away with the fields above
      // them, so the footer sticks to the bottom of the scrollport and paints the
      // panel's own background — without it the fields would show through as they
      // passed underneath. Its own `padding-bottom` replaces the panel's, which is
      // 0 for exactly this reason.
      //
      // Sticky is a floor, not the plan. Measured at a 729px viewport the panel is
      // 668px against a 681px cap, so nothing scrolls and the switch is never left
      // half-hidden behind the footer. The `padding:8px 0` below is what buys that:
      // at the platform's own 12px the content came to 694px and the 启用 switch sat
      // 15px under the footer at rest.
      `.${C.modalPanel}>.${C.footer}{position:sticky;bottom:0;background:${BG_LAYER_2};` +
        `padding:8px 0 16px}`,
      // `padding-bottom:10px` rather than `margin-bottom`: the first field group
      // already carries 10px of its own, so this makes the title-to-first-field
      // boundary the same 20px as every boundary below it. No hairline there —
      // a heading belongs to what follows it and should not be fenced off.
      `.${C.modalTitle}{margin:0;padding:0 0 8px;font-size:14px;font-weight:500;line-height:22px;` +
        `color:${LABEL_PRIMARY}}`,
      // The card, verbatim from the platform's own settings cards.
      `.${C.card}{border:.5px solid ${BORDER_L4};background:${BG_LAYER_3};border-radius:12px;flex:none}`,
      `.${C.cardHead}{display:flex;align-items:center;gap:8px;padding:12px}`,
      `.${C.cardTitle}{margin:0;flex:1;min-width:0;font-size:14px;font-weight:500;line-height:22px;color:${LABEL_PRIMARY}}`,
      `.${C.cardNote}{color:${LABEL_TERTIARY};font-size:12px;line-height:1.5;margin:0}`,
      `.${C.cardBody}{border-top:.5px solid ${BORDER_L2};margin:0 12px;padding:12px 0;` +
        `display:flex;flex-direction:column;gap:8px}`,
      // A card that fills its panel and hands the leftover height to its body, so
      // the skills list scrolls inside the card instead of the whole dialog.
      `.${C.cardGrow}{flex:1;min-height:0;display:flex;flex-direction:column}`,
      `.${C.cardBodyGrow}{flex:1;min-height:0;overflow:hidden}`,
      `.${C.badge}{font-size:12px;line-height:1.5;color:${LABEL_TERTIARY};flex:none}`,
      `.${C.hint}{color:${LABEL_TERTIARY};margin:0;font-size:12px;line-height:1.5}`,
      `.${C.notice}{border-radius:12px;padding:8px 12px;font-size:13px;line-height:1.5}`,
      `.${C.noticeWarn}{background:${BG_LAYER_2};color:${LABEL_SECONDARY}}`,
      `.${C.noticeError}{background:color-mix(in srgb, ${ERROR} 12%, transparent);color:${ERROR}}`,
      `.${C.noticeOk}{background:${BG_LAYER_2};color:${LABEL_SECONDARY}}`,
      `.${C.noticeNeutral}{background:color-mix(in srgb, ${LABEL_SECONDARY} 12%, transparent);color:${LABEL_SECONDARY}}`,
      `.${C.empty}{color:${LABEL_TERTIARY};margin:0;font-size:13px;padding:12px 0}`,
      // `margin-top:auto` keeps the save bar at the bottom of the first tab however
      // short its content is, so switching tabs does not move it.
      `.${C.footer}{display:flex;justify-content:flex-end;align-items:center;gap:8px;padding:12px 0 4px;` +
        `border-top:.5px solid ${BORDER_L2};flex:none;margin-top:auto}`,
      `.${C.promptPresets},.${C.promptPresetFields}{display:flex;flex-direction:column;gap:16px}`,
      `.${C.promptPresets}>button{align-self:flex-start}`,
      `.${C.promptPresetActions}{display:flex;flex-wrap:wrap;align-items:center;gap:8px}`,
      `.${C.discard},.${C.save}{appearance:none;font:inherit;font-size:13px;line-height:1.5;cursor:pointer;` +
        `border-radius:12px;padding:5px 14px;border:1px solid transparent}`,
      `.${C.discard}{border-color:${BORDER_L2};color:${LABEL_SECONDARY};background:0 0}`,
      `.${C.discard}:hover:not(:disabled){color:${LABEL_PRIMARY}}`,
      `.${C.save}{background:${BRAND};color:var(--dsw-alias-label-primary-inverted,#fff)}`,
      `.${C.discard}:disabled,.${C.save}:disabled{opacity:.5;cursor:not-allowed}`,
      // Form controls, to the platform's own input metrics.
      `.${C.control}{font:inherit;font-size:13px;line-height:1.5;color:${LABEL_PRIMARY};background:${BG_LAYER_3};` +
        `border:.5px solid ${BORDER_L4};border-radius:12px;padding:0 12px;height:36px;min-width:180px;max-width:320px}`,
      `select.${C.control}{height:36px;padding:0 8px}`,
      `.${C.sectionDialog} .${C.card}:has(.${C.subCard}),.${C.sectionDialog} .${C.card}:has(.${C.skillList}){border:0;background:transparent}`,
      `.${C.sectionDialog} .${C.card}:has(.${C.subCard})>.${C.cardBody},.${C.sectionDialog} .${C.card}:has(.${C.skillList})>.${C.cardBody}{border:0;margin:0;padding:0}`,
      `.wsp7k_selectOption:hover,.wsp7k_selectOption:focus-visible{background:${HOVER_BG}!important;outline:none}`,
      `.wsp7k_selectOption:focus{outline:none}`,
      `@container (max-width:500px){.wsp7k_field{flex-direction:column;align-items:stretch!important;gap:4px!important}` +
        `.wsp7k_field>div{width:auto!important;flex:auto!important}.wsp7k_field button[aria-haspopup=listbox]{min-width:0!important;width:100%;max-width:100%!important}` +
        `.${C.subTop}{display:grid;grid-template-columns:minmax(0,1fr) auto 32px}` +
        `.${C.subRoute}{grid-row:2;grid-column:1/-1;margin-left:0;overflow:hidden;text-overflow:ellipsis}` +
        `.${C.subTop}>.wsp7k_toggleSwitch{grid-row:1;grid-column:3}` +
        `.${C.routeRow}{grid-template-columns:1fr}}`,
      `.${C.control}:focus-visible{border-color:${BRAND};outline:none}`,
    ].join('');

    if (typeof document !== 'undefined') {
      const selector = 'style[data-plugin-css=' + JSON.stringify(CSS_OWNER) + ']';
      const existing = document.querySelector(selector);
      if (!existing) {
        const tag = document.createElement('style');
        tag.dataset.plugin = 'dsh-workplace-pro';
        tag.dataset.pluginCss = CSS_OWNER;
        tag.textContent = SECTION_CSS;
        document.head.appendChild(tag);
      } else if (existing.textContent !== SECTION_CSS) {
        // Editing this stylesheet and having nothing change is the worst kind of
        // confusing: the module hot-reloads, the markup updates, and the old rules
        // stay applied because a previous version already added the tag. Replacing
        // the text is what makes a stylesheet edit observable without a hard reload.
        existing.textContent = SECTION_CSS;
      }
    }

    const s = {
      field: { display: 'flex', alignItems: 'center', gap: 8, minHeight: 36 },
      fieldLabel: { width: 132, flex: '0 0 132px', fontSize: FONT_SECONDARY, color: LABEL_SECONDARY },
      fieldValue: { flex: 1, minWidth: 0, fontSize: FONT_SECONDARY },
      // The inline counterpart of the stylesheet's card class. The notices,
      // hints and empty states keep their own definitions further down, which
      // predate the stylesheet and are still referenced from state-dependent
      // call sites.
      // Form controls follow the platform's own input metrics, so a select here
      // is the same height and radius as a select anywhere else in Settings.
      select: {
        font: 'inherit', fontSize: FONT_SECONDARY, color: LABEL_PRIMARY, background: BG_LAYER_3,
        border: '0.5px solid ' + BORDER_L4, borderRadius: 12, padding: '0 8px', height: 36,
        minWidth: 180, maxWidth: 320,
      },
      input: {
        font: 'inherit', fontSize: FONT_SECONDARY, color: LABEL_PRIMARY, background: BG_LAYER_3,
        border: '0.5px solid ' + BORDER_L4, borderRadius: 12, padding: '0 12px', height: 36,
        width: '100%', boxSizing: 'border-box',
      },
      textarea: {
        font: 'inherit', fontSize: FONT_SECONDARY, color: LABEL_PRIMARY, background: BG_LAYER_3,
        border: '0.5px solid ' + BORDER_L4, borderRadius: 12, padding: '6px 12px', width: '100%',
        boxSizing: 'border-box', minHeight: 56, resize: 'vertical', lineHeight: '19px',
      },
      hint: { fontSize: 12, color: LABEL_TERTIARY, lineHeight: '16px' },
      // No width cap: the field sits above a full-width list, and a capped box on a
      // panel this wide reads as a leftover rather than as a search field.
      search: { flex: '1 1 auto', minWidth: 0 },
      button: {
        font: 'inherit', fontSize: FONT_SECONDARY, color: LABEL_PRIMARY, background: 'transparent',
        border: '0.5px solid ' + BORDER_L2, borderRadius: 12, padding: '5px 14px', cursor: 'pointer', lineHeight: '1.5',
        // A button's label is the button. Without these two the flex algorithm
        // treats it as shrinkable like any other item, so a crowded row crushes
        // 编辑 into 编/辑 on two lines — which reads as a rendering fault rather
        // than as a layout that ran out of room. Refusing to shrink makes the row
        // wrap instead, which is the honest failure.
        whiteSpace: 'nowrap', flexShrink: 0,
      },
      buttonPrimary: {
        font: 'inherit', fontSize: FONT_SECONDARY, color: token('--dsw-alias-label-primary-inverted', '#ffffff'),
        background: BRAND, border: '0.5px solid transparent', borderRadius: 12, padding: '4px 12px',
        cursor: 'pointer', lineHeight: '18px', whiteSpace: 'nowrap', flexShrink: 0,
      },
      buttonDisabled: { opacity: 0.5, cursor: 'not-allowed' },
      row: {
        display: 'flex', alignItems: 'center', gap: 8, rowGap: 6, flexWrap: 'wrap', padding: '5px 10px',
        borderRadius: 10, fontSize: FONT_SECONDARY, minHeight: 28,
      },
      // The floor is the point: `overflowWrap: anywhere` on a zero-width flex item
      // breaks a name one character per line, which is what 高级顾问 did before
      // this. A name is the row's identity and must stay readable; the row wraps
      // around it rather than crushing it.
      // The flexible item: it takes the slack and truncates. `min-width: 0` is what
      // lets a flex item shrink below its content; without it the row overflows.
      rowName: { flex: '1 1 auto', minWidth: 0 },
      pill: (colour) => ({
        fontSize: 12, padding: '1px 8px', borderRadius: 999, fontWeight: 500, whiteSpace: 'nowrap',
        color: colour, background: 'color-mix(in srgb, ' + colour + ' 12%, transparent)',
      }),
      notice: (colour) => ({
        fontSize: FONT_SECONDARY, color: colour, background: 'color-mix(in srgb, ' + colour + ' 10%, transparent)',
        borderRadius: 12, padding: '6px 10px', lineHeight: '19px', whiteSpace: 'pre-wrap',
      }),
      empty: { fontSize: FONT_SECONDARY, color: LABEL_TERTIARY, padding: '6px 10px' },
      // The injection preview. Preformatted because this is a *prompt*, not
      // prose: its line breaks and heading levels are part of what the model
      // receives, so reflowing it would show something the model never sees.
      previewText: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12, lineHeight: '18px',
        whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: LABEL_PRIMARY,
        background: BG_LAYER_1, border: '0.5px solid ' + BORDER_L2, borderRadius: 12,
        padding: '8px 10px', margin: 0, maxHeight: 240, overflow: 'auto',
      },
      previewHead: { display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
      previewGroup: { display: 'flex', flexDirection: 'column', gap: 8 },
      previewSection: { display: 'flex', flexDirection: 'column', gap: 4 },
    };

export { CSS_OWNER, C, SECTION_CSS, s };
