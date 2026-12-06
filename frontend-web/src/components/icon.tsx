import type { SVGProps } from "react";

export type IconName =
  | "home"
  | "briefcase"
  | "building"
  | "users"
  | "calendar"
  | "award"
  | "card"
  | "bell"
  | "chart"
  | "history"
  | "shield"
  | "user"
  | "search"
  | "filter"
  | "plus"
  | "chevron-left"
  | "chevron-right"
  | "chevron-down"
  | "download"
  | "external"
  | "check"
  | "x"
  | "menu"
  | "logout"
  | "sparkles"
  | "mail"
  | "map-pin"
  | "clock"
  | "alert"
  | "refresh"
  | "edit"
  | "eye"
  | "arrow-right"
  | "phone"
  | "graduation"
  | "file"
  | "rupee"
  | "lock"
  | "link"
  | "sun"
  | "moon"
  | "monitor";

type Props = SVGProps<SVGSVGElement> & {
  name: IconName;
  size?: number;
};

export function Icon({ name, size = 18, ...props }: Props) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
    ...props,
  };

  switch (name) {
    case "home":
      return (
        <svg {...common}>
          <path d="M3 10.8 12 3l9 7.8" />
          <path d="M5.5 9.5V21h13V9.5" />
          <path d="M9.5 21v-6h5v6" />
        </svg>
      );
    case "briefcase":
      return (
        <svg {...common}>
          <rect x="2.5" y="7" width="19" height="13" rx="2.5" />
          <path d="M8.5 7V5.5A2.5 2.5 0 0 1 11 3h2a2.5 2.5 0 0 1 2.5 2.5V7" />
          <path d="M2.5 12.5h19" />
          <path d="M10 12.5v2h4v-2" />
        </svg>
      );
    case "building":
      return (
        <svg {...common}>
          <rect x="4" y="2.5" width="16" height="19" rx="2" />
          <path d="M8 6h2M14 6h2M8 10h2M14 10h2M8 14h2M14 14h2M10 21.5v-4h4v4" />
        </svg>
      );
    case "users":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.2" />
          <path d="M2.8 20c.5-3.4 3-5.2 6.2-5.2s5.7 1.8 6.2 5.2" />
          <path d="M16 5.2a3 3 0 0 1 0 5.6M17.5 14.8c2.1.5 3.4 2.2 3.7 5.2" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...common}>
          <rect x="3" y="4.5" width="18" height="17" rx="2.5" />
          <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
          <path d="M7.5 13.5h2M14.5 13.5h2M7.5 17.5h2M14.5 17.5h2" />
        </svg>
      );
    case "award":
      return (
        <svg {...common}>
          <circle cx="12" cy="9" r="5.5" />
          <path d="m8.5 13.5-1.3 7 4.8-2.7 4.8 2.7-1.3-7" />
        </svg>
      );
    case "card":
      return (
        <svg {...common}>
          <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
          <path d="M2.5 9.5h19M6 15h4" />
        </svg>
      );
    case "bell":
      return (
        <svg {...common}>
          <path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 7.5h16C20 15 18 14 18 9Z" />
          <path d="M10 20a2.2 2.2 0 0 0 4 0" />
        </svg>
      );
    case "chart":
      return (
        <svg {...common}>
          <path d="M3.5 21h17" />
          <rect x="5" y="12" width="3.2" height="6" rx="1" />
          <rect x="10.4" y="8" width="3.2" height="10" rx="1" />
          <rect x="15.8" y="4" width="3.2" height="14" rx="1" />
        </svg>
      );
    case "history":
      return (
        <svg {...common}>
          <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" />
          <path d="M3.2 4.5v4.2h4.2" />
          <path d="M12 7.5V12l3 2" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common}>
          <path d="M12 2.8 20 6v5.7c0 5-3.4 8.2-8 9.5-4.6-1.3-8-4.5-8-9.5V6l8-3.2Z" />
          <path d="m8.8 12 2.2 2.2 4.2-4.4" />
        </svg>
      );
    case "user":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="3.7" />
          <path d="M4.5 21c.6-4 3.4-6 7.5-6s6.9 2 7.5 6" />
        </svg>
      );
    case "search":
      return (
        <svg {...common}>
          <circle cx="10.8" cy="10.8" r="6.8" />
          <path d="m16 16 4.5 4.5" />
        </svg>
      );
    case "filter":
      return (
        <svg {...common}>
          <path d="M3 5h18l-7 8v5.5l-4 2V13L3 5Z" />
        </svg>
      );
    case "plus":
      return (
        <svg {...common}>
          <path d="M12 4.5v15M4.5 12h15" />
        </svg>
      );
    case "chevron-left":
      return (
        <svg {...common}>
          <path d="m15 18-6-6 6-6" />
        </svg>
      );
    case "chevron-right":
      return (
        <svg {...common}>
          <path d="m9 18 6-6-6-6" />
        </svg>
      );
    case "chevron-down":
      return (
        <svg {...common}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      );
    case "download":
      return (
        <svg {...common}>
          <path d="M12 3v12M7.5 10.5 12 15l4.5-4.5" />
          <path d="M4 17v2.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V17" />
        </svg>
      );
    case "external":
      return (
        <svg {...common}>
          <path d="M14 4h6v6M20 4l-9 9" />
          <path d="M18 13.5V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19V8a1.5 1.5 0 0 1 1.5-1.5H10" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path d="m4.5 12.5 5 5 10-11" />
        </svg>
      );
    case "x":
      return (
        <svg {...common}>
          <path d="M5 5l14 14M19 5 5 19" />
        </svg>
      );
    case "menu":
      return (
        <svg {...common}>
          <path d="M3.5 6.5h17M3.5 12h17M3.5 17.5h17" />
        </svg>
      );
    case "logout":
      return (
        <svg {...common}>
          <path d="M9 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H9" />
          <path d="M15 8l4 4-4 4M19 12H9" />
        </svg>
      );
    case "sparkles":
      return (
        <svg {...common}>
          <path d="M12 3.5 13.5 9 19 10.5 13.5 12 12 17.5 10.5 12 5 10.5 10.5 9 12 3.5Z" />
          <path d="M18.5 16.5 19 18.5 21 19l-2 .5-.5 2-.5-2-2-.5 2-.5.5-2Z" />
        </svg>
      );
    case "mail":
      return (
        <svg {...common}>
          <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" />
          <path d="m3.5 6 8.5 7 8.5-7" />
        </svg>
      );
    case "map-pin":
      return (
        <svg {...common}>
          <path d="M20 10c0 5.5-8 11-8 11s-8-5.5-8-11a8 8 0 1 1 16 0Z" />
          <circle cx="12" cy="10" r="2.8" />
        </svg>
      );
    case "clock":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5.3l3.4 2" />
        </svg>
      );
    case "alert":
      return (
        <svg {...common}>
          <path d="M10.3 3.6 2.4 17.4A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.6L13.7 3.6a2 2 0 0 0-3.4 0Z" />
          <path d="M12 9v4M12 16.5v.5" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...common}>
          <path d="M20.5 8A9 9 0 0 0 4.2 6.2L3 8" />
          <path d="M3 3v5h5M3.5 16A9 9 0 0 0 19.8 17.8L21 16" />
          <path d="M21 21v-5h-5" />
        </svg>
      );
    case "edit":
      return (
        <svg {...common}>
          <path d="M4 20h4.5L20 8.5 15.5 4 4 15.5V20Z" />
          <path d="m13.5 6 4.5 4.5" />
        </svg>
      );
    case "eye":
      return (
        <svg {...common}>
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case "arrow-right":
      return (
        <svg {...common}>
          <path d="M4 12h16M14 6l6 6-6 6" />
        </svg>
      );
    case "phone":
      return (
        <svg {...common}>
          <path d="M6.2 3h3l1.4 4-2 1.4a13 13 0 0 0 5 5L15 11.4l4 1.4v3a2.5 2.5 0 0 1-2.7 2.5C9 17.7 4.3 13 3.7 5.7A2.5 2.5 0 0 1 6.2 3Z" />
        </svg>
      );
    case "graduation":
      return (
        <svg {...common}>
          <path d="m2.5 9 9.5-5 9.5 5-9.5 5-9.5-5Z" />
          <path d="M6 11.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5M21.5 9v6" />
        </svg>
      );
    case "file":
      return (
        <svg {...common}>
          <path d="M6 2.5h8l4 4V21H6V2.5Z" />
          <path d="M14 2.5V7h4M9 12h6M9 16h6" />
        </svg>
      );
    case "rupee":
      return (
        <svg {...common}>
          <path d="M7 4h10M7 8h10M7 12h4c3 0 5-1.7 5-4M7 12l7 8" />
        </svg>
      );
    case "lock":
      return (
        <svg {...common}>
          <rect x="4.5" y="10" width="15" height="11" rx="2.5" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14.5v2.5" />
        </svg>
      );
    case "link":
      return (
        <svg {...common}>
          <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.1-3.1a4.5 4.5 0 0 0-6.4-6.4L11.5 6" />
          <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.1 3.1a4.5 4.5 0 0 0 6.4 6.4L12.5 18" />
        </svg>
      );
    case "sun":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4l1.4-1.4M18 6l1.4-1.4" />
        </svg>
      );
    case "moon":
      return (
        <svg {...common}>
          <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
        </svg>
      );
    case "monitor":
      return (
        <svg {...common}>
          <rect x="3" y="4.5" width="18" height="12" rx="2" />
          <path d="M8.5 21h7M12 16.5V21" />
        </svg>
      );
    default:
      return null;
  }
}
