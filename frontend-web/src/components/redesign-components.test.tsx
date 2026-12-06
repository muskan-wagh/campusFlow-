import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Breadcrumbs } from "./breadcrumbs";
import { ConfirmDialog } from "./confirm-dialog";
import { PageSkeleton, Skeleton, SkeletonTable } from "./skeleton";
import { ThemeProvider, ThemeToggle } from "./theme";
import { ToastProvider, useToast } from "./toast";

describe("Breadcrumbs", () => {
  it("renders a nav with links and marks the current page", () => {
    render(<Breadcrumbs items={[{ label: "Drives", href: "/dashboard/tpo/drives" }, { label: "SWE" }]} />);
    expect(screen.getByRole("navigation", { name: /breadcrumb/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Drives" })).toHaveAttribute("href", "/dashboard/tpo/drives");
    expect(screen.getByText("SWE")).toHaveAttribute("aria-current", "page");
  });
});

describe("ConfirmDialog", () => {
  it("gates the destructive action behind confirmation", async () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <ConfirmDialog
        open
        onClose={onClose}
        onConfirm={onConfirm}
        title="Archive this drive?"
        confirmLabel="Archive drive"
        tone="danger"
      />,
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Archive drive" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("does not render when closed", () => {
    render(<ConfirmDialog open={false} onClose={() => {}} onConfirm={() => {}} title="X" />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("Skeletons", () => {
  it("renders skeleton placeholders", () => {
    const { container } = render(
      <>
        <Skeleton />
        <SkeletonTable rows={2} columns={3} />
        <PageSkeleton />
      </>,
    );
    expect(container.querySelectorAll(".skeleton").length).toBeGreaterThan(0);
  });
});

describe("Theme", () => {
  it("toggles the document theme", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    const toggle = await screen.findByRole("button");
    // cycle order: system -> light -> dark -> system
    await user.click(toggle);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    await user.click(screen.getByRole("button"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    await user.click(screen.getByRole("button"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });
});

function ToastTrigger() {
  const { toast } = useToast();
  return (
    <button type="button" onClick={() => toast({ title: "Saved", tone: "success" })}>
      Fire toast
    </button>
  );
}

describe("Toast", () => {
  it("shows a dismissible toast", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Fire toast" }));
    expect(await screen.findByText("Saved")).toBeInTheDocument();
  });
});
