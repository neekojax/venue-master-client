import { createContext, useContext } from "react";
import type { AuthzDomain, AuthzOptions, AuthzPermission, AuthzRoleTemplate } from "./api";
import {
  fetchEndpoints,
  fetchFrontendRoutes,
  fetchPermission,
  fetchPermissions,
  fetchPrincipalAuthorization,
  fetchPrincipals,
  fetchRoleAccess,
  fetchRoleTemplates,
} from "./api";

export const platformReader = {
  fetchEndpoints,
  fetchFrontendRoutes,
  fetchPermission,
  fetchPermissions,
  fetchPrincipalAuthorization,
  fetchPrincipals,
  fetchRoleAccess,
  fetchRoleTemplates,
};
export type DirectoryReader = typeof platformReader;

export interface AuthzPageContextValue {
  reader: DirectoryReader;
  canExport: boolean;
  audit?: {
    organization: string;
    refresh: () => Promise<void>;
    authorizeExport: () => Promise<void>;
  };
  canManage: boolean;
  options: AuthzOptions;
  domains: AuthzDomain[];
  roles: AuthzRoleTemplate[];
  permissions: AuthzPermission[];
  publishSuccess: (version?: number, reviewId?: number) => void;
  refreshMetadata: () => Promise<void>;
}

export const defaultOptions: AuthzOptions = {
  principal_types: ["user", "service"],
  risk_levels: ["low", "medium", "high", "critical"],
  public_modes: ["protected", "public", "hmac_read", "hmac_write"],
  requirement_types: ["any", "all", "authenticated"],
  domain_resolvers: [],
  statuses: [0, 1],
};

const AuthzPageContext = createContext<AuthzPageContextValue | null>(null);

export const AuthzPageProvider = AuthzPageContext.Provider;

export function useAuthzPage() {
  const value = useContext(AuthzPageContext);
  if (!value) throw new Error("useAuthzPage must be used inside AuthzPageProvider");
  return value;
}
