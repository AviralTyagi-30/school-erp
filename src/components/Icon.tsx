import type { SVGProps } from "react";

export type IconName =
  | "dashboard"
  | "students"
  | "teacher"
  | "academics"
  | "exam"
  | "attendance"
  | "marks"
  | "results"
  | "activity"
  | "settings"
  | "account"
  | "menu"
  | "close"
  | "logout"
  | "plus"
  | "search"
  | "chevronDown"
  | "check"
  | "alert"
  | "eye"
  | "eyeOff"
  | "edit"
  | "key"
  | "arrowRight"
  | "refresh"
  | "clock"
  | "shield";

interface IconProps extends SVGProps<SVGSVGElement> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 20, ...props }: IconProps) {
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
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...common} {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.4" />
          <rect x="14" y="3" width="7" height="7" rx="1.4" />
          <rect x="3" y="14" width="7" height="7" rx="1.4" />
          <rect x="14" y="14" width="7" height="7" rx="1.4" />
        </svg>
      );
    case "students":
      return (
        <svg {...common} {...props}>
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3.5 20a5.5 5.5 0 0 1 11 0" />
          <path d="M16 5.5a3 3 0 0 1 0 5.8" />
          <path d="M17.5 14.5a5 5 0 0 1 3 4.5" />
        </svg>
      );
    case "teacher":
      return (
        <svg {...common} {...props}>
          <circle cx="12" cy="7" r="3" />
          <path d="M6 20v-1.2A5.8 5.8 0 0 1 11.8 13h.4a5.8 5.8 0 0 1 5.8 5.8V20" />
          <path d="M4 4h16" />
        </svg>
      );
    case "academics":
      return (
        <svg {...common} {...props}>
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" />
          <path d="M4 18.5V5.5" />
          <path d="M8 7h8M8 11h6" />
        </svg>
      );
    case "exam":
      return (
        <svg {...common} {...props}>
          <path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
          <path d="M9 8h6M9 12h6M9 16h3" />
        </svg>
      );
    case "attendance":
      return (
        <svg {...common} {...props}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M8 3v4M16 3v4M3 10h18" />
          <path d="m8 15 2 2 4-4" />
        </svg>
      );
    case "marks":
      return (
        <svg {...common} {...props}>
          <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
        </svg>
      );
    case "results":
      return (
        <svg {...common} {...props}>
          <path d="M5 3h11l4 4v14H5z" />
          <path d="M15 3v5h5M9 13h6M9 17h6" />
        </svg>
      );
    case "activity":
      return (
        <svg {...common} {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common} {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.6 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15.4 4.6a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.14.37.36.7.66.96.3.26.67.4 1.06.4H21a2 2 0 1 1 0 4h-.09c-.39 0-.76.14-1.06.4-.3.26-.52.6-.66.96Z" />
        </svg>
      );
    case "account":
      return (
        <svg {...common} {...props}>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 21a7 7 0 0 1 14 0" />
        </svg>
      );
    case "menu":
      return (
        <svg {...common} {...props}>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      );
    case "close":
      return (
        <svg {...common} {...props}>
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      );
    case "logout":
      return (
        <svg {...common} {...props}>
          <path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5" />
          <path d="M15 8l4 4-4 4M9 12h10" />
        </svg>
      );
    case "plus":
      return (
        <svg {...common} {...props}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case "search":
      return (
        <svg {...common} {...props}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
      );
    case "chevronDown":
      return (
        <svg {...common} {...props}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      );
    case "check":
      return (
        <svg {...common} {...props}>
          <path d="m5 12 4 4L19 6" />
        </svg>
      );
    case "alert":
      return (
        <svg {...common} {...props}>
          <path d="M12 3 2.5 20h19z" />
          <path d="M12 9v5M12 17h.01" />
        </svg>
      );
    case "eye":
      return (
        <svg {...common} {...props}>
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      );
    case "eyeOff":
      return (
        <svg {...common} {...props}>
          <path d="m3 3 18 18M10.6 6.2A9.9 9.9 0 0 1 12 6c6.5 0 10 6 10 6a16 16 0 0 1-2.1 2.8M6.2 6.2C3.5 8 2 12 2 12s3.5 6 10 6a9.7 9.7 0 0 0 4.2-.9" />
        </svg>
      );
    case "edit":
      return (
        <svg {...common} {...props}>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
        </svg>
      );
    case "key":
      return (
        <svg {...common} {...props}>
          <circle cx="8" cy="15" r="4" />
          <path d="m11 12 8-8M16 4l4 4M14 6l2 2" />
        </svg>
      );
    case "arrowRight":
      return (
        <svg {...common} {...props}>
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...common} {...props}>
          <path d="M20 7v5h-5M4 17v-5h5" />
          <path d="M6.1 8a7 7 0 0 1 11.8-1.5L20 12M4 12l2.1 5.5A7 7 0 0 0 17.9 16" />
        </svg>
      );
    case "clock":
      return (
        <svg {...common} {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common} {...props}>
          <path d="M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6z" />
          <path d="m8.5 12 2.3 2.3 4.7-5" />
        </svg>
      );
  }
}
