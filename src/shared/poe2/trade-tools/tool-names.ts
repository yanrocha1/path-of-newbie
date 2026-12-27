export const TRADE_TOOLS = ['find_items_for_sale', 'link_to_item'] as const
export type TradeTool = (typeof TRADE_TOOLS)[number]
