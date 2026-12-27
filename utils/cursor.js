const CURSOR_PATTERN = /^(\d{1,16})_([a-f\d]{24})$/i;

function parseCursor(value) {
    if (typeof value !== 'string') return null;

    const match = CURSOR_PATTERN.exec(value);
    if (!match) return null;

    const timestamp = Number(match[1]);
    const createdAt = new Date(timestamp);
    if (!Number.isSafeInteger(timestamp) || Number.isNaN(createdAt.getTime())) {
        return null;
    }

    return { createdAt, id: match[2] };
}

function createCursor(item) {
    return `${new Date(item.createdAt).getTime()}_${item._id}`;
}

function cursorFilter(cursor) {
    return {
        $or: [
            { createdAt: { $lt: cursor.createdAt } },
            { createdAt: cursor.createdAt, _id: { $lt: cursor.id } }
        ]
    };
}

module.exports = { parseCursor, createCursor, cursorFilter };
