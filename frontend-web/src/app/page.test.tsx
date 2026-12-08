import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ThemeProvider } from "@/components/theme";
import Home from "./page";

it("offers both sign up and sign in on the landing page", () => {
  render(
    <ThemeProvider>
      <Home />
    </ThemeProvider>,
  );

  expect(screen.getAllByRole("link", { name: /sign up/i }).length).toBeGreaterThan(0);
  expect(screen.getAllByRole("link", { name: /sign in/i }).length).toBeGreaterThan(0);

  for (const link of screen.getAllByRole("link")) {
    if (/sign up|create your student account/i.test(link.textContent ?? "")) {
      expect(link).toHaveAttribute("href", "/signup");
    }
  }
});
