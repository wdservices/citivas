/** Human-readable labels + colors for activity log actions (shared by
 *  the admin Activity Logs page and the user dashboard Activity tab). */
export const ACTION_LABELS: Record<string, string> = {
  create_listing: "Created Listing",
  edit_listing: "Edited Listing",
  delete_listing: "Deleted Listing",
  create_event: "Created Event",
  edit_event: "Edited Event",
  delete_event: "Deleted Event",
  fund_wallet: "Funded Wallet",
  withdraw: "Withdrew Funds",
  register_event: "Registered for Event",
  cancel_registration: "Cancelled Registration",
  create_booking: "Booked Property",
  claim_listing: "Claimed Listing",
  update_profile: "Updated Profile",
  submit_review: "Submitted Review",
  sign_in: "Signed In",
  sign_out: "Signed Out",
  sign_up: "Signed Up",
};

export const ACTION_COLORS: Record<string, string> = {
  create_listing: "bg-green-100 text-green-800",
  create_event: "bg-green-100 text-green-800",
  edit_listing: "bg-blue-100 text-blue-800",
  edit_event: "bg-blue-100 text-blue-800",
  delete_listing: "bg-red-100 text-red-800",
  delete_event: "bg-red-100 text-red-800",
  fund_wallet: "bg-emerald-100 text-emerald-800",
  withdraw: "bg-orange-100 text-orange-800",
  register_event: "bg-purple-100 text-purple-800",
  cancel_registration: "bg-amber-100 text-amber-800",
  create_booking: "bg-teal-100 text-teal-800",
  claim_listing: "bg-sky-100 text-sky-800",
  update_profile: "bg-slate-100 text-slate-800",
  submit_review: "bg-yellow-100 text-yellow-800",
  sign_in: "bg-gray-100 text-gray-800",
  sign_out: "bg-gray-100 text-gray-800",
  sign_up: "bg-indigo-100 text-indigo-800",
};

export const actionLabel = (action: string) => ACTION_LABELS[action] || action.replace(/_/g, " ");
