export const productSorts = ["newest", "oldest", "name-asc", "name-desc"] as const;
export type ProductSort = (typeof productSorts)[number];
