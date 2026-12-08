// The shadcn/ui components import cva from here. This used to be a hand-written copy that
// skipped default variants when a prop was passed as undefined and dropped `className`,
// so many buttons rendered unstyled. Use the real library instead.
export { cva, type VariantProps } from "class-variance-authority"
