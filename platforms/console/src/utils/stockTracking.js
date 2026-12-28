/** False for items kept "on hand" without a stock level, such as water or sugar. */
export const isStockTracked = (item) => item?.track_stock !== false

/** Beer is reported to the TTB and packaging runs use up packaging, so both always need stock. */
export const canSkipStock = (category) => category !== 'Finished Beer' && category !== 'Packaging'
