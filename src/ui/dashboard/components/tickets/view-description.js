import { label } from './ticket-model';

export const operatorLabels = { eq: 'Equals', ne: 'Does not equal', in: 'Is any of', not_in: 'Is none of', is_empty: 'Is empty', is_not_empty: 'Is not empty', gt: 'Greater than', gte: 'At least', lt: 'Less than', lte: 'At most', contains: 'Contains' };

export function readRules(value, invalid = []) {
    try {
        const rules = typeof value === 'string' ? JSON.parse(value) : value;
        return Array.isArray(rules) ? rules : invalid;
    } catch {
        return invalid;
    }
}

// Invalid bookmarked input still belongs to the list's ordinary error handling. A partial
// definition should neither take down the list nor describe missing criteria as "no filters".
export function viewDefinition(view) {
    if (!view || view.unavailable) return null;
    const filters = readRules(view.filters, null);
    const sort = readRules(view.sort, null);
    if (!filters?.every(rule => typeof rule?.field === 'string' && Object.hasOwn(operatorLabels, rule.operator))
        || !sort?.every(rule => typeof rule?.field === 'string' && ['asc', 'desc'].includes(rule.direction))) return null;
    return { name: view.name, filters, sort };
}

// Only describe the order that came with the list. The server sorts across pages.
export function sortDescription(sort, fields = []) {
    if (!sort.length) return 'Latest activity first';
    return sort.map(({field, direction}) => {
        const descending = direction === 'desc';
        if (field === 'priority') return descending ? 'Urgent first' : 'Low priority first';
        const name = fields.find(item => item.value === field)?.label
            || (field.startsWith('custom:') ? 'Custom field' : field === 'id' ? 'Ticket reference' : label(field.replace(/_id$/, '')));
        return `${name} ${descending ? 'descending' : 'ascending'}`;
    }).join(', then ');
}

export function viewQualifier(view, views) {
    const name = view.name.trim().toLowerCase();
    const namesakes = views.filter(item => item.name.trim().toLowerCase() === name);
    if (namesakes.length < 2) return '';
    const scope = label(view.visibility);
    if (!namesakes.some(item => item.id !== view.id && item.visibility === view.visibility)) return scope;
    const definition = viewDefinition(view);
    return definition ? `${scope} · ${sortDescription(definition.sort.slice(0, 1))} · check filters` : scope;
}
