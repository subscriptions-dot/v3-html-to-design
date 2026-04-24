# DESIGN.md - Design System Constraints

## 1. Core Principles

- **Aesthetic**: Modern, clean, professional dark mode UI.
- **Components**: Shadcn UI + Tailwind CSS.
- **Accessibility**: Full semantic HTML and ARIA support via Radix UI primitives.

## 2. Colors & Theming

- **Primary**: Cyan/Blue styling (accenting UI).
- **Background**: Dark slate theme (`bg-background`).
- **Surface/Card**: Slightly lighter dark slate (`bg-card`, `bg-popover`).
- **Border**: Subtle borders (`border-border`).
- **Text**: Light grey/white (`text-foreground`).
- Dark mode is default.

## 3. Typography

- Font Family: Inter, sans-serif
- Consistent sizing using standard Tailwind classes (`text-xs`, `text-sm`, `text-base`).
- UI elements generally use `text-xs` to `text-sm` for an application-like feel.

## 4. Component Usage

- **Buttons**: Must use Shadcn `Button` component with appropriate variants (`default`, `ghost`, `outline`, `icon`).
- **Dropdowns**: Use Shadcn `DropdownMenu` component for top menu bars, context menus, and select menus.
- **Dialogs/Modals**: Use Shadcn `Dialog` component for alerts, settings, and complex forms.
- **Forms**: Use Shadcn inputs and labels where applicable.

## 5. Layout Constraints

- Menus and overlays must have appropriate `z-index` (e.g., `z-[100000]`) to avoid clipping.
- Consistent padding and gap using Tailwind utilities (e.g., `p-2`, `gap-2`).
