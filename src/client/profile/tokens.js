

    const NS = 'settings.workspaceProfile';

    // ── design tokens ───────────────────────────────────────────────────────
    //
    // Only variables the running build actually defines, each with the value the
    // product resolves it to as a fallback. Inventing a token name produces a
    // property that silently does nothing.
    const token = (name, fallback) => 'var(' + name + ', ' + fallback + ')';
    const LABEL_PRIMARY = token('--dsw-alias-label-primary', '#0f1115');
    const LABEL_SECONDARY = token('--dsw-alias-label-secondary', '#61666b');
    const LABEL_TERTIARY = token('--dsw-alias-label-tertiary', '#81858c');
    const BORDER_L3 = token('--dsw-alias-border-l3', '#0000001f');
    // `l2` and `l4` are the two the platform's own Settings components use for
    // separators and card edges; both were read off that CSS, not guessed.
    const BORDER_L2 = token('--dsw-alias-border-l2', '#00000014');
    const BORDER_L4 = token('--dsw-alias-border-l4', '#00000029');
    const HOVER_BG = token('--dsw-alias-interactive-bg-hover', '#0000000a');
    const BG_LAYER_1 = token('--dsw-alias-bg-layer-1', '#ffffff');
    const BG_LAYER_2 = token('--dsw-alias-bg-layer-2', '#f5f6f7');
    const BG_LAYER_3 = token('--dsw-alias-bg-layer-3', '#ffffff');
    const SUCCESS = LABEL_SECONDARY;
    const ERROR = token('--dsw-alias-state-error-primary', '#ec1313');
    const WARN = LABEL_SECONDARY;
    const BRAND = token('--dsw-alias-brand-primary', '#4d6bfe');
    const FONT_SECONDARY = 'var(--dsh-content-font-size-secondary, 13px)';

export { NS, token, LABEL_PRIMARY, LABEL_SECONDARY, LABEL_TERTIARY, BORDER_L3, BORDER_L2, BORDER_L4, HOVER_BG, BG_LAYER_1, BG_LAYER_2, BG_LAYER_3, SUCCESS, ERROR, WARN, BRAND, FONT_SECONDARY };
