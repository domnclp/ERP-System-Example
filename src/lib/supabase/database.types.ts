
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "adjustments": {
                  Row: {
                    "amount": number,"archived_at": string | null,"corrects_cutoff_id": string | null,"created_at": string,"created_by": string | null,"cutoff_id": string,"employee_id": string,"id": string,"kind": string,"maternity_leave_period_id": string | null,"reason": string,"signed_on": string | null,"taxable": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"archived_at"?: string | null,"corrects_cutoff_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"cutoff_id": string,"employee_id": string,"id"?: string,"kind"?: string,"maternity_leave_period_id"?: string | null,"reason": string,"signed_on"?: string | null,"taxable"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"archived_at"?: string | null,"corrects_cutoff_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"cutoff_id"?: string,"employee_id"?: string,"id"?: string,"kind"?: string,"maternity_leave_period_id"?: string | null,"reason"?: string,"signed_on"?: string | null,"taxable"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "adjustments_corrects_cutoff_id_fkey"
      columns: ["corrects_cutoff_id"]
isOneToOne: false
      referencedRelation: "cutoffs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adjustments_cutoff_id_fkey"
      columns: ["cutoff_id"]
isOneToOne: false
      referencedRelation: "cutoffs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adjustments_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adjustments_maternity_leave_period_id_fkey"
      columns: ["maternity_leave_period_id"]
isOneToOne: false
      referencedRelation: "maternity_leave_periods"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_accounts": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"delete_requested_by": string | null,"deleted_at": string | null,"display_name": string,"email": string,"employee_id": string | null,"role_id": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"delete_requested_by"?: string | null,"deleted_at"?: string | null,"display_name": string,"email": string,"employee_id"?: string | null,"role_id"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"delete_requested_by"?: string | null,"deleted_at"?: string | null,"display_name"?: string,"email"?: string,"employee_id"?: string | null,"role_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_accounts_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: true
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "admin_accounts_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_preferences": {
                  Row: {
                    "theme": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "theme"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "theme"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"attendance_days": {
                  Row: {
                    "afternoon_in": string | null,"afternoon_out": string | null,"archived_at": string | null,"checked_at": string | null,"checked_by": string | null,"created_at": string,"day_decided_at": string | null,"day_decided_by": string | null,"day_decision": string | null,"day_request_off": boolean | null,"employee_id": string,"ends_next_day": boolean,"entered_at": string | null,"entered_by": string | null,"excused": boolean,"excused_at": string | null,"excused_by": string | null,"field_day": boolean,"id": string,"late_decided_at": string | null,"late_decided_by": string | null,"late_decision": string | null,"late_reason": string | null,"morning_in": string | null,"morning_out": string | null,"note": string | null,"overtime_decided_at": string | null,"overtime_decided_by": string | null,"overtime_decision": string | null,"overtime_minutes": number | null,"overtime_reason": string | null,"requested_afternoon_in": string | null,"requested_afternoon_out": string | null,"requested_excused": boolean | null,"requested_morning_in": string | null,"requested_morning_out": string | null,"requested_status": Database["public"]['Enums']["attendance_status"] | null,"source": Database["public"]['Enums']["attendance_source"],"status": Database["public"]['Enums']["attendance_status"],"undertime_decided_at": string | null,"undertime_decided_by": string | null,"undertime_decision": string | null,"undertime_reason": string | null,"updated_at": string,"work_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "afternoon_in"?: string | null,"afternoon_out"?: string | null,"archived_at"?: string | null,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"day_decided_at"?: string | null,"day_decided_by"?: string | null,"day_decision"?: string | null,"day_request_off"?: boolean | null,"employee_id": string,"ends_next_day"?: boolean,"entered_at"?: string | null,"entered_by"?: string | null,"excused"?: boolean,"excused_at"?: string | null,"excused_by"?: string | null,"field_day"?: boolean,"id"?: string,"late_decided_at"?: string | null,"late_decided_by"?: string | null,"late_decision"?: string | null,"late_reason"?: string | null,"morning_in"?: string | null,"morning_out"?: string | null,"note"?: string | null,"overtime_decided_at"?: string | null,"overtime_decided_by"?: string | null,"overtime_decision"?: string | null,"overtime_minutes"?: number | null,"overtime_reason"?: string | null,"requested_afternoon_in"?: string | null,"requested_afternoon_out"?: string | null,"requested_excused"?: boolean | null,"requested_morning_in"?: string | null,"requested_morning_out"?: string | null,"requested_status"?: Database["public"]['Enums']["attendance_status"] | null,"source"?: Database["public"]['Enums']["attendance_source"],"status": Database["public"]['Enums']["attendance_status"],"undertime_decided_at"?: string | null,"undertime_decided_by"?: string | null,"undertime_decision"?: string | null,"undertime_reason"?: string | null,"updated_at"?: string,"work_date": string
                  }
                  Update: {
                    "afternoon_in"?: string | null,"afternoon_out"?: string | null,"archived_at"?: string | null,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"day_decided_at"?: string | null,"day_decided_by"?: string | null,"day_decision"?: string | null,"day_request_off"?: boolean | null,"employee_id"?: string,"ends_next_day"?: boolean,"entered_at"?: string | null,"entered_by"?: string | null,"excused"?: boolean,"excused_at"?: string | null,"excused_by"?: string | null,"field_day"?: boolean,"id"?: string,"late_decided_at"?: string | null,"late_decided_by"?: string | null,"late_decision"?: string | null,"late_reason"?: string | null,"morning_in"?: string | null,"morning_out"?: string | null,"note"?: string | null,"overtime_decided_at"?: string | null,"overtime_decided_by"?: string | null,"overtime_decision"?: string | null,"overtime_minutes"?: number | null,"overtime_reason"?: string | null,"requested_afternoon_in"?: string | null,"requested_afternoon_out"?: string | null,"requested_excused"?: boolean | null,"requested_morning_in"?: string | null,"requested_morning_out"?: string | null,"requested_status"?: Database["public"]['Enums']["attendance_status"] | null,"source"?: Database["public"]['Enums']["attendance_source"],"status"?: Database["public"]['Enums']["attendance_status"],"undertime_decided_at"?: string | null,"undertime_decided_by"?: string | null,"undertime_decision"?: string | null,"undertime_reason"?: string | null,"updated_at"?: string,"work_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_days_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_name": string | null,"happened_at": string,"id": number,"new": Json | null,"old": Json | null,"record_id": string | null,"source": string,"subject": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_name"?: string | null,"happened_at"?: string,"id"?: never,"new"?: Json | null,"old"?: Json | null,"record_id"?: string | null,"source": string,"subject"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_name"?: string | null,"happened_at"?: string,"id"?: never,"new"?: Json | null,"old"?: Json | null,"record_id"?: string | null,"source"?: string,"subject"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cash_advances": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"cutoff_id": string,"days": number,"decided_at": string | null,"decided_by": string | null,"decision": string | null,"employee_id": string,"entered_by": string | null,"id": string,"note": string | null,"signed_on": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"cutoff_id": string,"days": number,"decided_at"?: string | null,"decided_by"?: string | null,"decision"?: string | null,"employee_id": string,"entered_by"?: string | null,"id"?: string,"note"?: string | null,"signed_on"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"cutoff_id"?: string,"days"?: number,"decided_at"?: string | null,"decided_by"?: string | null,"decision"?: string | null,"employee_id"?: string,"entered_by"?: string | null,"id"?: string,"note"?: string | null,"signed_on"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_advances_cutoff_id_fkey"
      columns: ["cutoff_id"]
isOneToOne: false
      referencedRelation: "cutoffs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_advances_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"certificate_prints": {
                  Row: {
                    "employee_id": string,"id": string,"print_year": number,"printed_at": string,"printed_by": string,"released_at": string | null,"released_by": string | null,"sequence": number,"with_pay": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "employee_id": string,"id"?: string,"print_year": number,"printed_at"?: string,"printed_by"?: string,"released_at"?: string | null,"released_by"?: string | null,"sequence": number,"with_pay"?: boolean
                  }
                  Update: {
                    "employee_id"?: string,"id"?: string,"print_year"?: number,"printed_at"?: string,"printed_by"?: string,"released_at"?: string | null,"released_by"?: string | null,"sequence"?: number,"with_pay"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificate_prints_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"confidential_leave_extensions": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"employee_id": string,"extra_days": number,"id": string,"order_ref": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"employee_id": string,"extra_days": number,"id"?: string,"order_ref": string,"year": number
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"employee_id"?: string,"extra_days"?: number,"id"?: string,"order_ref"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "confidential_leave_extensions_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"contribution_tables": {
                  Row: {
                    "agency": Database["public"]['Enums']["contribution_kind"],"archived_at": string | null,"created_at": string,"created_by": string | null,"effective_date": string,"id": string,"rows": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agency": Database["public"]['Enums']["contribution_kind"],"archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"effective_date": string,"id"?: string,"rows": NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "agency"?: Database["public"]['Enums']["contribution_kind"],"archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"effective_date"?: string,"id"?: string,"rows"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cutoff_events": {
                  Row: {
                    "actor": string | null,"created_at": string,"cutoff_id": string,"from_status": Database["public"]['Enums']["cutoff_status"],"id": string,"note": string | null,"to_status": Database["public"]['Enums']["cutoff_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor"?: string | null,"created_at"?: string,"cutoff_id": string,"from_status": Database["public"]['Enums']["cutoff_status"],"id"?: string,"note"?: string | null,"to_status": Database["public"]['Enums']["cutoff_status"]
                  }
                  Update: {
                    "actor"?: string | null,"created_at"?: string,"cutoff_id"?: string,"from_status"?: Database["public"]['Enums']["cutoff_status"],"id"?: string,"note"?: string | null,"to_status"?: Database["public"]['Enums']["cutoff_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "cutoff_events_cutoff_id_fkey"
      columns: ["cutoff_id"]
isOneToOne: false
      referencedRelation: "cutoffs"
      referencedColumns: ["id"]
    }
                  ]
                },"cutoffs": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"half": Database["public"]['Enums']["cutoff_half"],"id": string,"pay_day": string,"pay_month": string,"period_end": string,"period_start": string,"status": Database["public"]['Enums']["cutoff_status"],"status_note": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"half": Database["public"]['Enums']["cutoff_half"],"id"?: string,"pay_day": string,"pay_month": string,"period_end": string,"period_start": string,"status"?: Database["public"]['Enums']["cutoff_status"],"status_note"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"half"?: Database["public"]['Enums']["cutoff_half"],"id"?: string,"pay_day"?: string,"pay_month"?: string,"period_end"?: string,"period_start"?: string,"status"?: Database["public"]['Enums']["cutoff_status"],"status_note"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"deliveries": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"delivered_on": string,"employee_id": string,"id": string,"note": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"delivered_on": string,"employee_id": string,"id"?: string,"note"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"delivered_on"?: string,"employee_id"?: string,"id"?: string,"note"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "deliveries_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "archived_at": string | null,"colour": string,"created_at": string,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"colour"?: string,"created_at"?: string,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"colour"?: string,"created_at"?: string,"id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"due_date_rules": {
                  Row: {
                    "agency": Database["public"]['Enums']["remittance_agency"],"day": number | null,"december_day": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agency": Database["public"]['Enums']["remittance_agency"],"day"?: number | null,"december_day"?: number | null
                  }
                  Update: {
                    "agency"?: Database["public"]['Enums']["remittance_agency"],"day"?: number | null,"december_day"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"employee_pay_basis": {
                  Row: {
                    "archived_at": string | null,"basis": Database["public"]['Enums']["pay_basis"],"created_at": string,"created_by": string | null,"employee_id": string,"id": string,"start_date": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"basis": Database["public"]['Enums']["pay_basis"],"created_at"?: string,"created_by"?: string | null,"employee_id": string,"id"?: string,"start_date": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"basis"?: Database["public"]['Enums']["pay_basis"],"created_at"?: string,"created_by"?: string | null,"employee_id"?: string,"id"?: string,"start_date"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_pay_basis_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_personal_details": {
                  Row: {
                    "civil_status": Database["public"]['Enums']["civil_status"] | null,"created_at": string,"created_by": string | null,"employee_id": string,"sex": Database["public"]['Enums']["sex"] | null,"solo_parent": boolean,"solo_parent_id_expires": string | null,"solo_parent_id_no": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "civil_status"?: Database["public"]['Enums']["civil_status"] | null,"created_at"?: string,"created_by"?: string | null,"employee_id": string,"sex"?: Database["public"]['Enums']["sex"] | null,"solo_parent"?: boolean,"solo_parent_id_expires"?: string | null,"solo_parent_id_no"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "civil_status"?: Database["public"]['Enums']["civil_status"] | null,"created_at"?: string,"created_by"?: string | null,"employee_id"?: string,"sex"?: Database["public"]['Enums']["sex"] | null,"solo_parent"?: boolean,"solo_parent_id_expires"?: string | null,"solo_parent_id_no"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_personal_details_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: true
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_private": {
                  Row: {
                    "birth_date": string | null,"created_at": string,"employee_id": string,"home_address": string | null,"pagibig_no": string | null,"philhealth_no": string | null,"rdo_code": string | null,"sss_no": string | null,"tin": string | null,"updated_at": string,"zip_code": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "birth_date"?: string | null,"created_at"?: string,"employee_id": string,"home_address"?: string | null,"pagibig_no"?: string | null,"philhealth_no"?: string | null,"rdo_code"?: string | null,"sss_no"?: string | null,"tin"?: string | null,"updated_at"?: string,"zip_code"?: string | null
                  }
                  Update: {
                    "birth_date"?: string | null,"created_at"?: string,"employee_id"?: string,"home_address"?: string | null,"pagibig_no"?: string | null,"philhealth_no"?: string | null,"rdo_code"?: string | null,"sss_no"?: string | null,"tin"?: string | null,"updated_at"?: string,"zip_code"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_private_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: true
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_rates": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"daily_rate": number,"effective_date": string,"employee_id": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"daily_rate": number,"effective_date": string,"employee_id": string,"id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"daily_rate"?: number,"effective_date"?: string,"employee_id"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_rates_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"employees": {
                  Row: {
                    "archived_at": string | null,"contact_number": string | null,"created_at": string,"department_id": string,"employee_no": string,"employment_type": Database["public"]['Enums']["employment_type"],"first_name": string,"hire_date": string | null,"id": string,"job_designation_id": string,"last_name": string,"middle_name": string | null,"name_extension": string | null,"separated_on": string | null,"separation_reason": Database["public"]['Enums']["separation_reason"] | null,"status": Database["public"]['Enums']["employee_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"contact_number"?: string | null,"created_at"?: string,"department_id": string,"employee_no"?: string,"employment_type": Database["public"]['Enums']["employment_type"],"first_name": string,"hire_date"?: string | null,"id"?: string,"job_designation_id": string,"last_name": string,"middle_name"?: string | null,"name_extension"?: string | null,"separated_on"?: string | null,"separation_reason"?: Database["public"]['Enums']["separation_reason"] | null,"status"?: Database["public"]['Enums']["employee_status"],"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"contact_number"?: string | null,"created_at"?: string,"department_id"?: string,"employee_no"?: string,"employment_type"?: Database["public"]['Enums']["employment_type"],"first_name"?: string,"hire_date"?: string | null,"id"?: string,"job_designation_id"?: string,"last_name"?: string,"middle_name"?: string | null,"name_extension"?: string | null,"separated_on"?: string | null,"separation_reason"?: Database["public"]['Enums']["separation_reason"] | null,"status"?: Database["public"]['Enums']["employee_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employees_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employees_job_designation_in_department"
      columns: ["job_designation_id","department_id"]
isOneToOne: false
      referencedRelation: "job_designations"
      referencedColumns: ["id","department_id"]
    }
                  ]
                },"employer": {
                  Row: {
                    "address": string | null,"approved_by": string | null,"business_name": string | null,"certificate_signer_name": string | null,"certificate_signer_title": string | null,"email": string | null,"id": boolean,"office_place_id": string | null,"pagibig_no": string | null,"philhealth_no": string | null,"phone_numbers": string | null,"prepared_by": string | null,"rdo_code": string | null,"registered_name": string | null,"sss_no": string | null,"tin": string | null,"updated_at": string,"updated_by": string | null,"zip_code": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"approved_by"?: string | null,"business_name"?: string | null,"certificate_signer_name"?: string | null,"certificate_signer_title"?: string | null,"email"?: string | null,"id"?: boolean,"office_place_id"?: string | null,"pagibig_no"?: string | null,"philhealth_no"?: string | null,"phone_numbers"?: string | null,"prepared_by"?: string | null,"rdo_code"?: string | null,"registered_name"?: string | null,"sss_no"?: string | null,"tin"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"zip_code"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"approved_by"?: string | null,"business_name"?: string | null,"certificate_signer_name"?: string | null,"certificate_signer_title"?: string | null,"email"?: string | null,"id"?: boolean,"office_place_id"?: string | null,"pagibig_no"?: string | null,"philhealth_no"?: string | null,"phone_numbers"?: string | null,"prepared_by"?: string | null,"rdo_code"?: string | null,"registered_name"?: string | null,"sss_no"?: string | null,"tin"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"zip_code"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "employer_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "admin_accounts"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "employer_prepared_by_fkey"
      columns: ["prepared_by"]
isOneToOne: false
      referencedRelation: "admin_accounts"
      referencedColumns: ["user_id"]
    }
                  ]
                },"fresh_taps": {
                  Row: {
                    "challenge_id": string,"created_at": string,"credential_id": string | null,"factor_id": string | null,"purpose": string,"secret_hash": string,"tapped_at": string | null,"used_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"created_at"?: string,"credential_id"?: string | null,"factor_id"?: string | null,"purpose": string,"secret_hash": string,"tapped_at"?: string | null,"used_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "challenge_id"?: string,"created_at"?: string,"credential_id"?: string | null,"factor_id"?: string | null,"purpose"?: string,"secret_hash"?: string,"tapped_at"?: string | null,"used_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"government_loans": {
                  Row: {
                    "application_no": string | null,"archived_at": string | null,"created_at": string,"created_by": string | null,"employee_id": string,"first_month": string,"id": string,"kind": string,"last_month": string,"monthly_amount": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "application_no"?: string | null,"archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"employee_id": string,"first_month": string,"id"?: string,"kind": string,"last_month": string,"monthly_amount": number,"updated_at"?: string
                  }
                  Update: {
                    "application_no"?: string | null,"archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"employee_id"?: string,"first_month"?: string,"id"?: string,"kind"?: string,"last_month"?: string,"monthly_amount"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "government_loans_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"holidays": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"holiday_date": string,"id": string,"kind": Database["public"]['Enums']["holiday_kind"],"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"holiday_date": string,"id"?: string,"kind": Database["public"]['Enums']["holiday_kind"],"name": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"holiday_date"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["holiday_kind"],"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"inventory_categories": {
                  Row: {
                    "id": string,"name": string,"position": number,"stockroom": Database["public"]['Enums']["inventory_stockroom"]
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string,"position": number,"stockroom": Database["public"]['Enums']["inventory_stockroom"]
                  }
                  Update: {
                    "id"?: string,"name"?: string,"position"?: number,"stockroom"?: Database["public"]['Enums']["inventory_stockroom"]
                  }
                  Relationships: [
                    
                  ]
                },"inventory_changes": {
                  Row: {
                    "changed_at": string,"changed_by": string | null,"id": number,"line_id": string | null,"movement_id": string,"old": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string | null,"id"?: never,"line_id"?: string | null,"movement_id": string,"old": NonNullable<Json>
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string | null,"id"?: never,"line_id"?: string | null,"movement_id"?: string,"old"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_changes_movement_id_fkey"
      columns: ["movement_id"]
isOneToOne: false
      referencedRelation: "inventory_movements"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_counts": {
                  Row: {
                    "balance": number,"counted": number,"counted_at": string,"counted_by": string,"decided_at": string | null,"decided_by": string | null,"id": string,"item_id": string,"movement_id": string | null,"state": Database["public"]['Enums']["inventory_count_state"],"year_end_count_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "balance": number,"counted": number,"counted_at"?: string,"counted_by": string,"decided_at"?: string | null,"decided_by"?: string | null,"id": string,"item_id": string,"movement_id"?: string | null,"state": Database["public"]['Enums']["inventory_count_state"],"year_end_count_id"?: string | null
                  }
                  Update: {
                    "balance"?: number,"counted"?: number,"counted_at"?: string,"counted_by"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"item_id"?: string,"movement_id"?: string | null,"state"?: Database["public"]['Enums']["inventory_count_state"],"year_end_count_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_counts_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "inventory_balances"
      referencedColumns: ["item_id"]
    },{
      foreignKeyName: "inventory_counts_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "inventory_count_status"
      referencedColumns: ["item_id"]
    },{
      foreignKeyName: "inventory_counts_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "inventory_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_counts_movement_id_fkey"
      columns: ["movement_id"]
isOneToOne: true
      referencedRelation: "inventory_movements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_counts_year_end_count_id_fkey"
      columns: ["year_end_count_id"]
isOneToOne: false
      referencedRelation: "inventory_year_end_counts"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_items": {
                  Row: {
                    "archived_at": string | null,"category_id": string,"id": string,"lead_time_days": number,"name": string,"reorder_level": number | null,"size": string | null,"unit": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"category_id": string,"id"?: string,"lead_time_days"?: number,"name": string,"reorder_level"?: number | null,"size"?: string | null,"unit": string
                  }
                  Update: {
                    "archived_at"?: string | null,"category_id"?: string,"id"?: string,"lead_time_days"?: number,"name"?: string,"reorder_level"?: number | null,"size"?: string | null,"unit"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_items_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "inventory_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_movement_lines": {
                  Row: {
                    "id": string,"item_id": string,"line_total": number | null,"movement_id": string,"quantity": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"item_id": string,"line_total"?: number | null,"movement_id": string,"quantity": number
                  }
                  Update: {
                    "id"?: string,"item_id"?: string,"line_total"?: number | null,"movement_id"?: string,"quantity"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movement_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "inventory_balances"
      referencedColumns: ["item_id"]
    },{
      foreignKeyName: "inventory_movement_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "inventory_count_status"
      referencedColumns: ["item_id"]
    },{
      foreignKeyName: "inventory_movement_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "inventory_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movement_lines_movement_id_fkey"
      columns: ["movement_id"]
isOneToOne: false
      referencedRelation: "inventory_movements"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_movements": {
                  Row: {
                    "cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"delivered_by": string | null,"delivered_by_name": string | null,"employee_id": string | null,"id": string,"job_order_number": string | null,"kind": Database["public"]['Enums']["inventory_movement_kind"],"linked_id": string | null,"moved_on": string,"photo_path": string | null,"proof_kind": Database["public"]['Enums']["inventory_proof_kind"] | null,"proof_number": string | null,"reason": string | null,"recorded_at": string,"recorded_by": string,"stockroom": Database["public"]['Enums']["inventory_stockroom"] | null,"supplier_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"delivered_by"?: string | null,"delivered_by_name"?: string | null,"employee_id"?: string | null,"id": string,"job_order_number"?: string | null,"kind": Database["public"]['Enums']["inventory_movement_kind"],"linked_id"?: string | null,"moved_on": string,"photo_path"?: string | null,"proof_kind"?: Database["public"]['Enums']["inventory_proof_kind"] | null,"proof_number"?: string | null,"reason"?: string | null,"recorded_at"?: string,"recorded_by": string,"stockroom"?: Database["public"]['Enums']["inventory_stockroom"] | null,"supplier_id"?: string | null
                  }
                  Update: {
                    "cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"delivered_by"?: string | null,"delivered_by_name"?: string | null,"employee_id"?: string | null,"id"?: string,"job_order_number"?: string | null,"kind"?: Database["public"]['Enums']["inventory_movement_kind"],"linked_id"?: string | null,"moved_on"?: string,"photo_path"?: string | null,"proof_kind"?: Database["public"]['Enums']["inventory_proof_kind"] | null,"proof_number"?: string | null,"reason"?: string | null,"recorded_at"?: string,"recorded_by"?: string,"stockroom"?: Database["public"]['Enums']["inventory_stockroom"] | null,"supplier_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_delivered_by_fkey"
      columns: ["delivered_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_linked_id_fkey"
      columns: ["linked_id"]
isOneToOne: false
      referencedRelation: "inventory_movements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "inventory_suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_suppliers": {
                  Row: {
                    "address": string | null,"archived_at": string | null,"contact_person": string | null,"id": string,"name": string,"phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"archived_at"?: string | null,"contact_person"?: string | null,"id"?: string,"name": string,"phone"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"archived_at"?: string | null,"contact_person"?: string | null,"id"?: string,"name"?: string,"phone"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"inventory_year_end_counts": {
                  Row: {
                    "counted_at": string,"counted_by": string,"id": string,"stockroom": Database["public"]['Enums']["inventory_stockroom"],"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "counted_at"?: string,"counted_by": string,"id": string,"stockroom": Database["public"]['Enums']["inventory_stockroom"],"year": number
                  }
                  Update: {
                    "counted_at"?: string,"counted_by"?: string,"id"?: string,"stockroom"?: Database["public"]['Enums']["inventory_stockroom"],"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"inventory_year_end_list_lines": {
                  Row: {
                    "id": string,"item": string,"item_id": string,"list_id": string,"quantity": number,"stockroom": Database["public"]['Enums']["inventory_stockroom"],"total_cost": number,"unit": string,"unit_cost": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"item": string,"item_id": string,"list_id": string,"quantity": number,"stockroom": Database["public"]['Enums']["inventory_stockroom"],"total_cost": number,"unit": string,"unit_cost"?: number | null
                  }
                  Update: {
                    "id"?: string,"item"?: string,"item_id"?: string,"list_id"?: string,"quantity"?: number,"stockroom"?: Database["public"]['Enums']["inventory_stockroom"],"total_cost"?: number,"unit"?: string,"unit_cost"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_year_end_list_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "inventory_balances"
      referencedColumns: ["item_id"]
    },{
      foreignKeyName: "inventory_year_end_list_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "inventory_count_status"
      referencedColumns: ["item_id"]
    },{
      foreignKeyName: "inventory_year_end_list_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "inventory_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_year_end_list_lines_list_id_fkey"
      columns: ["list_id"]
isOneToOne: false
      referencedRelation: "inventory_year_end_lists"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_year_end_lists": {
                  Row: {
                    "id": string,"saved_at": string,"saved_by": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"saved_at"?: string,"saved_by": string,"year": number
                  }
                  Update: {
                    "id"?: string,"saved_at"?: string,"saved_by"?: string,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"itineraries": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"departure_time": string | null,"end_place_id": string | null,"finish_at_last_stop": boolean,"id": string,"itinerary_date": string,"prepared_by": string,"start_place_id": string | null,"vehicle_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"departure_time"?: string | null,"end_place_id"?: string | null,"finish_at_last_stop"?: boolean,"id": string,"itinerary_date": string,"prepared_by": string,"start_place_id"?: string | null,"vehicle_id"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"departure_time"?: string | null,"end_place_id"?: string | null,"finish_at_last_stop"?: boolean,"id"?: string,"itinerary_date"?: string,"prepared_by"?: string,"start_place_id"?: string | null,"vehicle_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "itineraries_prepared_by_fkey"
      columns: ["prepared_by"]
isOneToOne: false
      referencedRelation: "admin_accounts"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "itineraries_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "maintenance_equipment"
      referencedColumns: ["id"]
    }
                  ]
                },"itinerary_people": {
                  Row: {
                    "employee_id": string,"itinerary_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "employee_id": string,"itinerary_id": string
                  }
                  Update: {
                    "employee_id"?: string,"itinerary_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "itinerary_people_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "itinerary_people_itinerary_id_fkey"
      columns: ["itinerary_id"]
isOneToOne: false
      referencedRelation: "itineraries"
      referencedColumns: ["id"]
    }
                  ]
                },"itinerary_stops": {
                  Row: {
                    "address": string | null,"contact_number": string | null,"contact_person": string | null,"instructions": string | null,"itinerary_id": string,"place_id": string | null,"position": number,"purpose": string,"stop_time": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"contact_number"?: string | null,"contact_person"?: string | null,"instructions"?: string | null,"itinerary_id": string,"place_id"?: string | null,"position": number,"purpose": string,"stop_time"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"contact_number"?: string | null,"contact_person"?: string | null,"instructions"?: string | null,"itinerary_id"?: string,"place_id"?: string | null,"position"?: number,"purpose"?: string,"stop_time"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "itinerary_stops_itinerary_id_fkey"
      columns: ["itinerary_id"]
isOneToOne: false
      referencedRelation: "itineraries"
      referencedColumns: ["id"]
    }
                  ]
                },"job_designations": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"department_id": string,"field_staff": boolean,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"department_id": string,"field_staff"?: boolean,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"department_id"?: string,"field_staff"?: boolean,"id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_designations_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    }
                  ]
                },"leave_entitlements": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"days": number,"employee_id": string,"id": string,"kind": Database["public"]['Enums']["leave_kind"],"note": string | null,"updated_at": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"days": number,"employee_id": string,"id"?: string,"kind": Database["public"]['Enums']["leave_kind"],"note"?: string | null,"updated_at"?: string,"year": number
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"days"?: number,"employee_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["leave_kind"],"note"?: string | null,"updated_at"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "leave_entitlements_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_checklist": {
                  Row: {
                    "action": string,"mark": Database["public"]['Enums']["checklist_mark"],"position": number,"problem_id": string | null,"service_id": string,"task": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"mark": Database["public"]['Enums']["checklist_mark"],"position": number,"problem_id"?: string | null,"service_id": string,"task": string
                  }
                  Update: {
                    "action"?: string,"mark"?: Database["public"]['Enums']["checklist_mark"],"position"?: number,"problem_id"?: string | null,"service_id"?: string,"task"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_checklist_problem_id_fkey"
      columns: ["problem_id"]
isOneToOne: false
      referencedRelation: "maintenance_problems"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_checklist_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "maintenance_service"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_equipment": {
                  Row: {
                    "archived_at": string | null,"category": Database["public"]['Enums']["equipment_category"],"fuel_type": Database["public"]['Enums']["fuel_type"] | null,"id": string,"identifier": string | null,"location": string | null,"model": string | null,"name": string,"next_due": string | null,"next_due_km": number | null,"out_of_service": boolean,"photo_path": string | null,"start_km": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"category": Database["public"]['Enums']["equipment_category"],"fuel_type"?: Database["public"]['Enums']["fuel_type"] | null,"id": string,"identifier"?: string | null,"location"?: string | null,"model"?: string | null,"name": string,"next_due"?: string | null,"next_due_km"?: number | null,"out_of_service"?: boolean,"photo_path"?: string | null,"start_km"?: number | null
                  }
                  Update: {
                    "archived_at"?: string | null,"category"?: Database["public"]['Enums']["equipment_category"],"fuel_type"?: Database["public"]['Enums']["fuel_type"] | null,"id"?: string,"identifier"?: string | null,"location"?: string | null,"model"?: string | null,"name"?: string,"next_due"?: string | null,"next_due_km"?: number | null,"out_of_service"?: boolean,"photo_path"?: string | null,"start_km"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"maintenance_problems": {
                  Row: {
                    "close_reason": string | null,"description": string,"equipment_id": string,"id": string,"reported_at": string,"service_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "close_reason"?: string | null,"description": string,"equipment_id": string,"id": string,"reported_at"?: string,"service_id"?: string | null
                  }
                  Update: {
                    "close_reason"?: string | null,"description"?: string,"equipment_id"?: string,"id"?: string,"reported_at"?: string,"service_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_problems_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "maintenance_equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_problems_equipment_id_service_id_fkey"
      columns: ["equipment_id","service_id"]
isOneToOne: false
      referencedRelation: "maintenance_service"
      referencedColumns: ["equipment_id","id"]
    }
                  ]
                },"maintenance_receipts": {
                  Row: {
                    "file_path": string,"id": string,"name": string,"service_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "file_path": string,"id": string,"name": string,"service_id": string
                  }
                  Update: {
                    "file_path"?: string,"id"?: string,"name"?: string,"service_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_receipts_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "maintenance_service"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_service": {
                  Row: {
                    "completed_on": string,"cost": number | null,"description": string,"equipment_id": string,"id": string,"odometer_km": number | null,"pms_km": number | null,"shop": string | null,"work": Database["public"]['Enums']["maintenance_work"]
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_on": string,"cost"?: number | null,"description": string,"equipment_id": string,"id": string,"odometer_km"?: number | null,"pms_km"?: number | null,"shop"?: string | null,"work": Database["public"]['Enums']["maintenance_work"]
                  }
                  Update: {
                    "completed_on"?: string,"cost"?: number | null,"description"?: string,"equipment_id"?: string,"id"?: string,"odometer_km"?: number | null,"pms_km"?: number | null,"shop"?: string | null,"work"?: Database["public"]['Enums']["maintenance_work"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_service_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "maintenance_equipment"
      referencedColumns: ["id"]
    }
                  ]
                },"maternity_leave_periods": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"days": number,"employee_id": string,"filed_on": string,"id": string,"paid_cutoff_id": string | null,"sss_benefit": number | null,"starts_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"days": number,"employee_id": string,"filed_on": string,"id"?: string,"paid_cutoff_id"?: string | null,"sss_benefit"?: number | null,"starts_on": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"days"?: number,"employee_id"?: string,"filed_on"?: string,"id"?: string,"paid_cutoff_id"?: string | null,"sss_benefit"?: number | null,"starts_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "maternity_leave_periods_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maternity_leave_periods_paid_cutoff_id_fkey"
      columns: ["paid_cutoff_id"]
isOneToOne: false
      referencedRelation: "cutoffs"
      referencedColumns: ["id"]
    }
                  ]
                },"minimum_wages": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"daily_rate": number,"effective_date": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"daily_rate": number,"effective_date": string,"id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"daily_rate"?: number,"effective_date"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"moved_due_dates": {
                  Row: {
                    "agency": Database["public"]['Enums']["remittance_agency"],"due_on": string | null,"month": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agency": Database["public"]['Enums']["remittance_agency"],"due_on"?: string | null,"month": string
                  }
                  Update: {
                    "agency"?: Database["public"]['Enums']["remittance_agency"],"due_on"?: string | null,"month"?: string
                  }
                  Relationships: [
                    
                  ]
                },"overtime": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"decided_at": string | null,"decided_by": string | null,"employee_id": string,"id": string,"minutes": number,"reason": string,"requested_by": string | null,"status": Database["public"]['Enums']["overtime_status"],"updated_at": string,"work_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"employee_id": string,"id"?: string,"minutes": number,"reason": string,"requested_by"?: string | null,"status"?: Database["public"]['Enums']["overtime_status"],"updated_at"?: string,"work_date": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"employee_id"?: string,"id"?: string,"minutes"?: number,"reason"?: string,"requested_by"?: string | null,"status"?: Database["public"]['Enums']["overtime_status"],"updated_at"?: string,"work_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "overtime_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"payroll_settings": {
                  Row: {
                    "afternoon_break_end": string,"afternoon_break_start": string,"afternoon_start": string,"grace_minutes": number,"id": boolean,"leave_annual_days": number,"leave_by_hire_month": (number)[],"leave_sick_days": number,"morning_break_end": string,"morning_break_start": string,"morning_end": string,"night_differential_percent": number,"rest_days": (number)[],"updated_at": string,"updated_by": string | null,"work_end": string,"work_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "afternoon_break_end"?: string,"afternoon_break_start"?: string,"afternoon_start"?: string,"grace_minutes"?: number,"id"?: boolean,"leave_annual_days"?: number,"leave_by_hire_month"?: (number)[],"leave_sick_days"?: number,"morning_break_end"?: string,"morning_break_start"?: string,"morning_end"?: string,"night_differential_percent"?: number,"rest_days"?: (number)[],"updated_at"?: string,"updated_by"?: string | null,"work_end"?: string,"work_start"?: string
                  }
                  Update: {
                    "afternoon_break_end"?: string,"afternoon_break_start"?: string,"afternoon_start"?: string,"grace_minutes"?: number,"id"?: boolean,"leave_annual_days"?: number,"leave_by_hire_month"?: (number)[],"leave_sick_days"?: number,"morning_break_end"?: string,"morning_break_start"?: string,"morning_end"?: string,"night_differential_percent"?: number,"rest_days"?: (number)[],"updated_at"?: string,"updated_by"?: string | null,"work_end"?: string,"work_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"payslips": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"cutoff_id": string,"employee_id": string,"gross": number,"id": string,"lines": NonNullable<Json>,"net": number,"saved_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"cutoff_id": string,"employee_id": string,"gross": number,"id"?: string,"lines": NonNullable<Json>,"net": number,"saved_by"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"cutoff_id"?: string,"employee_id"?: string,"gross"?: number,"id"?: string,"lines"?: NonNullable<Json>,"net"?: number,"saved_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payslips_cutoff_id_fkey"
      columns: ["cutoff_id"]
isOneToOne: false
      referencedRelation: "cutoffs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payslips_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"permission_grants": {
                  Row: {
                    "action": Database["public"]['Enums']["app_action"],"archived_at": string | null,"created_at": string,"expires_at": string | null,"granted_by": string | null,"id": string,"module": Database["public"]['Enums']["app_module"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": Database["public"]['Enums']["app_action"],"archived_at"?: string | null,"created_at"?: string,"expires_at"?: string | null,"granted_by"?: string | null,"id"?: string,"module": Database["public"]['Enums']["app_module"],"user_id": string
                  }
                  Update: {
                    "action"?: Database["public"]['Enums']["app_action"],"archived_at"?: string | null,"created_at"?: string,"expires_at"?: string | null,"granted_by"?: string | null,"id"?: string,"module"?: Database["public"]['Enums']["app_module"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "permission_grants_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "admin_accounts"
      referencedColumns: ["user_id"]
    }
                  ]
                },"previous_employer_pay": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"employee_id": string,"id": string,"tax_withheld": number,"taxable_pay": number,"updated_at": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"employee_id": string,"id"?: string,"tax_withheld": number,"taxable_pay": number,"updated_at"?: string,"year": number
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"employee_id"?: string,"id"?: string,"tax_withheld"?: number,"taxable_pay"?: number,"updated_at"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "previous_employer_pay_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"remittances": {
                  Row: {
                    "agency": Database["public"]['Enums']["remittance_agency"],"created_at": string,"id": string,"month": string,"note": string | null,"paid_on": string,"reference_no": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agency": Database["public"]['Enums']["remittance_agency"],"created_at"?: string,"id"?: string,"month": string,"note"?: string | null,"paid_on": string,"reference_no": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "agency"?: Database["public"]['Enums']["remittance_agency"],"created_at"?: string,"id"?: string,"month"?: string,"note"?: string | null,"paid_on"?: string,"reference_no"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"report_downloads": {
                  Row: {
                    "cutoff_id": string | null,"downloaded_at": string,"downloaded_by": string,"employee_id": string | null,"id": number,"period": string,"report": Database["public"]['Enums']["report_kind"]
                  }
                  ComputedFields: never
                  Insert: {
                    "cutoff_id"?: string | null,"downloaded_at"?: string,"downloaded_by"?: string,"employee_id"?: string | null,"id"?: never,"period": string,"report": Database["public"]['Enums']["report_kind"]
                  }
                  Update: {
                    "cutoff_id"?: string | null,"downloaded_at"?: string,"downloaded_by"?: string,"employee_id"?: string | null,"id"?: never,"period"?: string,"report"?: Database["public"]['Enums']["report_kind"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "report_downloads_cutoff_id_fkey"
      columns: ["cutoff_id"]
isOneToOne: false
      referencedRelation: "cutoffs"
      referencedColumns: ["id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "action": Database["public"]['Enums']["app_action"],"module": Database["public"]['Enums']["app_module"],"role_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": Database["public"]['Enums']["app_action"],"module": Database["public"]['Enums']["app_module"],"role_id": string
                  }
                  Update: {
                    "action"?: Database["public"]['Enums']["app_action"],"module"?: Database["public"]['Enums']["app_module"],"role_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"description": string | null,"id": string,"is_super_admin": boolean,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_super_admin"?: boolean,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_super_admin"?: boolean,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sign_in_tries": {
                  Row: {
                    "last_try_at": string | null,"step": string,"user_id": string,"wait_until": string | null,"wrong_tries": number
                  }
                  ComputedFields: never
                  Insert: {
                    "last_try_at"?: string | null,"step": string,"user_id": string,"wait_until"?: string | null,"wrong_tries"?: number
                  }
                  Update: {
                    "last_try_at"?: string | null,"step"?: string,"user_id"?: string,"wait_until"?: string | null,"wrong_tries"?: number
                  }
                  Relationships: [
                    
                  ]
                },"terminal_punches": {
                  Row: {
                    "device_sn": string,"employee_id": string | null,"id": string,"problem": string | null,"punch_time": string,"received_at": string,"slot": string | null,"terminal_id": string,"used": boolean,"work_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "device_sn": string,"employee_id"?: string | null,"id"?: string,"problem"?: string | null,"punch_time": string,"received_at"?: string,"slot"?: string | null,"terminal_id": string,"used"?: boolean,"work_date": string
                  }
                  Update: {
                    "device_sn"?: string,"employee_id"?: string | null,"id"?: string,"problem"?: string | null,"punch_time"?: string,"received_at"?: string,"slot"?: string | null,"terminal_id"?: string,"used"?: boolean,"work_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "terminal_punches_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"thirteenth_month_payments": {
                  Row: {
                    "amount": number,"basic_pay": number,"created_at": string,"daily_rate": number | null,"employee_id": string,"estimated_days": number,"id": string,"paid_on": string,"saved_by": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"basic_pay": number,"created_at"?: string,"daily_rate"?: number | null,"employee_id": string,"estimated_days": number,"id"?: string,"paid_on"?: string,"saved_by"?: string,"year": number
                  }
                  Update: {
                    "amount"?: number,"basic_pay"?: number,"created_at"?: string,"daily_rate"?: number | null,"employee_id"?: string,"estimated_days"?: number,"id"?: string,"paid_on"?: string,"saved_by"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "thirteenth_month_payments_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"withholding_tables": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"effective_date": string,"id": string,"kind": Database["public"]['Enums']["withholding_kind"],"rows": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"effective_date": string,"id"?: string,"kind"?: Database["public"]['Enums']["withholding_kind"],"rows": NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"effective_date"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["withholding_kind"],"rows"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "inventory_balances": {
                  Row: {
                    "balance": number | null,"item_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"inventory_count_status": {
                  Row: {
                    "item_id": string,"last_counted_on": string | null,"last_state": Database["public"]['Enums']["inventory_count_state"] | null,"moved_since_count": boolean | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"inventory_last_prices": {
                  Row: {
                    "item_id": string,"unit_price": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "inventory_movement_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "inventory_balances"
      referencedColumns: ["item_id"]
    },{
      foreignKeyName: "inventory_movement_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "inventory_count_status"
      referencedColumns: ["item_id"]
    },{
      foreignKeyName: "inventory_movement_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "inventory_items"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_supplier_totals": {
                  Row: {
                    "last": string | null,"receipts": number | null,"spent": number | null,"supplier_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "inventory_suppliers"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "add_maternity_pay":
{ Args: { "p_benefit": number,"p_cutoff": string,"p_differential": number,"p_period": string }; Returns: undefined
                           },
"admin_names":
{ Args: { "p_ids": (string)[] }; Returns: {
              "display_name": string,"user_id": string
            }[]
                           },
"approve_cutoff":
{ Args: { "p_approved_by": string,"p_cutoff_id": string,"p_payslips": Json }; Returns: undefined
                           },
"approve_empty_day":
{ Args: { "p_cutoff_id": string,"p_date": string,"p_employee_id": string }; Returns: undefined
                           },
"archived_accounts_in_use":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"attendance_break_minutes":
{ Args: { "p_from": number,"p_to": number,"s": Omit<Database["public"]['Tables']["payroll_settings"]['Row'], Database["public"]['Tables']["payroll_settings"]['ComputedFields']> }; Returns: number
                           },
"attendance_clock_minutes":
{ Args: { "p_time": string }; Returns: number
                           },
"attendance_is_day_off":
{ Args: { "p_date": string,"p_rest_days": (number)[] }; Returns: boolean
                           },
"attendance_is_day_request":
{ Args: { "p_status": Database["public"]['Enums']["attendance_status"] }; Returns: boolean
                           },
"attendance_overtime_minutes":
{ Args: { "p_end": string,"p_field_day"?: boolean,"p_in": string,"p_next_day"?: boolean,"p_out": string,"p_start": string,"p_status": Database["public"]['Enums']["attendance_status"] }; Returns: number
                           },
"attendance_short_minutes":
{ Args: { "d": Omit<Database["public"]['Tables']["attendance_days"]['Row'], Database["public"]['Tables']["attendance_days"]['ComputedFields']>,"s": Omit<Database["public"]['Tables']["payroll_settings"]['Row'], Database["public"]['Tables']["payroll_settings"]['ComputedFields']> }; Returns: {
              "late": number,"undertime": number
            }[]
                           },
"audit_label":
{ Args: { "p_value": Json }; Returns: Json
                           },
"audit_two_factor_reset":
{ Args: { "p_user": string }; Returns: undefined
                           },
"clear_generated_password":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"clear_password_and_sessions":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"code_try":
{ Args: { "p_challenge": string,"p_user": string }; Returns: number
                           },
"contribution_version_user":
{ Args: { "p_agency": Database["public"]['Enums']["contribution_kind"],"p_id": string,"p_start": string }; Returns: string
                           },
"current_cutoff_calendar":
{ Args: Record<PropertyKey, never>; Returns: {
              "holidays": Json,"period_end": string,"period_start": string,"rest_days": (number)[]
            }[]
                           },
"cutoff_open_for":
{ Args: { "p_date": string }; Returns: boolean
                           },
"decide_cash_advance":
{ Args: { "p_cutoff_id": string,"p_decision": string,"p_id": string,"p_updated_at": string }; Returns: undefined
                           },
"decide_day_overtime":
{ Args: { "p_cutoff_id": string,"p_day_id": string,"p_decision": string,"p_minutes"?: number,"p_reason"?: string,"p_updated_at": string }; Returns: undefined
                           },
"decide_day_request":
{ Args: { "p_cutoff_id": string,"p_day_id": string,"p_day_off_work"?: boolean,"p_decision": string,"p_replacement"?: Database["public"]['Enums']["attendance_status"],"p_updated_at": string }; Returns: undefined
                           },
"decide_time_request":
{ Args: { "p_cutoff_id": string,"p_day_id": string,"p_decision": string,"p_kind": string,"p_reason"?: string,"p_updated_at": string }; Returns: undefined
                           },
"delete_employee":
{ Args: { "p_id": string }; Returns: undefined
                           },
"employer_letterhead":
{ Args: Record<PropertyKey, never>; Returns: {
              "address": string,"approved_by_name": string,"business_name": string,"email": string,"phone_numbers": string
            }[]
                           },
"fill_present_days":
{ Args: { "p_days": (string)[] }; Returns: {
              "added": number,"skipped": number
            }[]
                           },
"fixed_pay_on":
{ Args: { "p_date": string }; Returns: {
              "employee_id": string
            }[]
                           },
"has_permission":
{ Args: { "p_action": Database["public"]['Enums']["app_action"],"p_module": Database["public"]['Enums']["app_module"] }; Returns: boolean
                           },
"import_attendance_days":
{ Args: { "p_cutoff_id": string,"p_days": Json }; Returns: {
              "added": number,"own": (number)[],"skipped": (number)[],"updated": number
            }[]
                           },
"inventory_archive_item":
{ Args: { "p_item": string }; Returns: undefined
                           },
"inventory_average_at":
{ Args: { "p_item": string,"p_on": string }; Returns: {
              "average": number,"balance": number
            }[]
                           },
"inventory_cancel_movement":
{ Args: { "p_id": string,"p_reason": string }; Returns: undefined
                           },
"inventory_change_movement":
{ Args: { "p_date": string,"p_delivered_by"?: string,"p_delivered_by_name"?: string,"p_employee": string,"p_id": string,"p_job_order": string,"p_lines": Json,"p_photo": string,"p_proof_kind"?: Database["public"]['Enums']["inventory_proof_kind"],"p_proof_number": string,"p_reason"?: string,"p_supplier"?: string }; Returns: undefined
                           },
"inventory_change_names":
{ Args: { "p": Json }; Returns: Json
                           },
"inventory_check_file":
{ Args: { "p_path": string }; Returns: undefined
                           },
"inventory_count_item":
{ Args: { "p_counted": number,"p_id": string,"p_item": string,"p_on": string,"p_year_end": string }; Returns: Database["public"]['Enums']["inventory_count_state"]
                           },
"inventory_decide_count":
{ Args: { "p_approve": boolean,"p_count": string }; Returns: undefined
                           },
"inventory_delete_item":
{ Args: { "p_item": string }; Returns: undefined
                           },
"inventory_employees":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"name": string
            }[]
                           },
"inventory_record_issue":
{ Args: { "p_date": string,"p_employee": string,"p_id": string,"p_job_order": string,"p_lines": Json,"p_photo": string,"p_stockroom": Database["public"]['Enums']["inventory_stockroom"] }; Returns: undefined
                           },
"inventory_record_receipt":
{ Args: { "p_date": string,"p_delivered_by"?: string,"p_delivered_by_name"?: string,"p_employee": string,"p_id": string,"p_lines": Json,"p_photo": string,"p_proof_kind": Database["public"]['Enums']["inventory_proof_kind"],"p_proof_number": string,"p_supplier": string,"p_supplier_address"?: string,"p_supplier_contact"?: string,"p_supplier_phone"?: string }; Returns: undefined
                           },
"inventory_record_return":
{ Args: { "p_date": string,"p_id": string,"p_lines": Json,"p_linked": string,"p_photo": string,"p_reason": string }; Returns: Database["public"]['Enums']["inventory_movement_kind"]
                           },
"inventory_record_write_off":
{ Args: { "p_date": string,"p_id": string,"p_item": string,"p_photo": string,"p_quantity": number,"p_reason": string }; Returns: undefined
                           },
"inventory_report_lines":
{ Args: { "p_from"?: string,"p_job_order"?: string,"p_to"?: string }; Returns: {
              "cancel_reason": string,"cancelled_at": string,"cancelled_by": string,"employee": string,"item": string,"item_id": string,"job_order_number": string,"kind": Database["public"]['Enums']["inventory_movement_kind"],"line_id": string,"locked": boolean,"moved_on": string,"movement_id": string,"photo_path": string,"proof_kind": Database["public"]['Enums']["inventory_proof_kind"],"proof_number": string,"quantity": number,"reason": string,"recorded_at": string,"recorded_by": string,"size": string,"supplier": string,"unit": string
            }[]
                           },
"inventory_require":
{ Args: { "p_action": Database["public"]['Enums']["app_action"] }; Returns: undefined
                           },
"inventory_restore_item":
{ Args: { "p_item": string }; Returns: undefined
                           },
"inventory_save_count":
{ Args: { "p_counted": number,"p_id": string,"p_item": string }; Returns: Database["public"]['Enums']["inventory_count_state"]
                           },
"inventory_save_year_end_list":
{ Args: { "p_id": string,"p_lines": Json,"p_year": number }; Returns: undefined
                           },
"inventory_send_year_end_count":
{ Args: { "p_id": string,"p_rows": Json,"p_stockroom": Database["public"]['Enums']["inventory_stockroom"],"p_year": number }; Returns: undefined
                           },
"inventory_set_opening_cost":
{ Args: { "p_item": string,"p_unit_cost": number }; Returns: undefined
                           },
"inventory_set_reorder":
{ Args: { "p_item": string,"p_lead_time": number,"p_level": number }; Returns: undefined
                           },
"inventory_stock_card":
{ Args: { "p_item": string }; Returns: {
              "cancel_reason": string,"cancelled_at": string,"cancelled_by": string,"employee": string,"job_order_number": string,"kind": Database["public"]['Enums']["inventory_movement_kind"],"line_id": string,"line_total": number,"locked": boolean,"moved_on": string,"movement_id": string,"photo_path": string,"proof_kind": Database["public"]['Enums']["inventory_proof_kind"],"proof_number": string,"quantity": number,"reason": string,"recorded_at": string,"recorded_by": string,"returned": boolean,"supplier": string
            }[]
                           },
"inventory_stock_card_changes":
{ Args: { "p_item"?: string }; Returns: {
              "changed_at": string,"changed_by": string,"item": string,"kind": Database["public"]['Enums']["inventory_movement_kind"],"line_id": string,"movement_id": string,"new": Json,"old": Json
            }[]
                           },
"inventory_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"is_admin_employee":
{ Args: { "p_employee_id": string }; Returns: boolean
                           },
"is_super_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"itinerary_busy":
{ Args: Record<PropertyKey, never>; Returns: {
              "archived_at": string,"departure_time": string,"id": string,"itinerary_date": string,"people": (string)[],"people_ids": (string)[],"vehicle_id": string
            }[]
                           },
"itinerary_choices":
{ Args: Record<PropertyKey, never>; Returns: {
              "detail": string,"id": string,"kind": string,"name": string,"out_of_service": boolean
            }[]
                           },
"itinerary_employer":
{ Args: Record<PropertyKey, never>; Returns: {
              "company": string,"tin": string
            }[]
                           },
"itinerary_expire":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"itinerary_list":
{ Args: Record<PropertyKey, never>; Returns: {
              "archived_at": string,"departure_time": string,"employee_ids": (string)[],"id": string,"itinerary_date": string,"people": (string)[],"stops": number,"vehicle": string,"vehicle_id": string
            }[]
                           },
"itinerary_office_place":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"itinerary_save":
{ Args: { "p_date": string,"p_departure": string,"p_end"?: string,"p_finish_at_last_stop"?: boolean,"p_id": string,"p_people": (string)[],"p_start"?: string,"p_stops": Json,"p_vehicle": string }; Returns: undefined
                           },
"itinerary_set_archived":
{ Args: { "p_archived": boolean,"p_id": string }; Returns: undefined
                           },
"leave_balances":
{ Args: { "p_employee": string,"p_year": number }; Returns: {
              "allowed": number,"kind": Database["public"]['Enums']["leave_kind"],"note": string,"source": string,"used": number
            }[]
                           },
"leave_balances_for_year":
{ Args: { "p_year": number }; Returns: {
              "allowed": number,"employee_id": string,"kind": Database["public"]['Enums']["leave_kind"],"note": string,"source": string,"used": number
            }[]
                           },
"maintenance_change_photo":
{ Args: { "p_id": string,"p_photo": string }; Returns: undefined
                           },
"maintenance_check_file":
{ Args: { "p_kind": string,"p_path": string }; Returns: undefined
                           },
"maintenance_close_report":
{ Args: { "p_equipment": string,"p_problem": string,"p_reason": string }; Returns: undefined
                           },
"maintenance_correct_checklist":
{ Args: { "p_equipment": string,"p_marks": Json,"p_service": string }; Returns: undefined
                           },
"maintenance_is_vehicle":
{ Args: { "p_category": Database["public"]['Enums']["equipment_category"] }; Returns: boolean
                           },
"maintenance_list":
{ Args: Record<PropertyKey, never>; Returns: {
              "archived_at": string,"category": Database["public"]['Enums']["equipment_category"],"fuel_type": Database["public"]['Enums']["fuel_type"],"id": string,"identifier": string,"last_pms_km": number,"last_repair": string,"latest_km": number,"location": string,"model": string,"name": string,"needs_repair": boolean,"next_due": string,"next_due_km": number,"out_of_service": boolean,"photo_path": string
            }[]
                           },
"maintenance_lock_active":
{ Args: { "p_id": string }; Returns: undefined
                           },
"maintenance_report":
{ Args: { "p_description": string,"p_equipment": string,"p_id": string }; Returns: undefined
                           },
"maintenance_require":
{ Args: { "p_action": Database["public"]['Enums']["app_action"] }; Returns: undefined
                           },
"maintenance_save_equipment":
{ Args: { "p_category": Database["public"]['Enums']["equipment_category"],"p_change_photo": boolean,"p_create": boolean,"p_due": string,"p_fuel": Database["public"]['Enums']["fuel_type"],"p_id": string,"p_identifier": string,"p_location": string,"p_model": string,"p_name": string,"p_next_km": number,"p_photo": string,"p_start_km": number }; Returns: undefined
                           },
"maintenance_save_marks":
{ Args: { "p_create": boolean,"p_equipment": string,"p_marks": Json,"p_service": string }; Returns: undefined
                           },
"maintenance_save_receipts":
{ Args: { "p_equipment": string,"p_files": Json,"p_previous": string,"p_replace": string,"p_service": string }; Returns: undefined
                           },
"maintenance_save_service":
{ Args: { "p_change_due": boolean,"p_checklist": Json,"p_cost": number,"p_create": boolean,"p_date": string,"p_description": string,"p_due": string,"p_equipment": string,"p_fixed": (string)[],"p_fuel": Database["public"]['Enums']["fuel_type"],"p_id": string,"p_km": number,"p_next_km": number,"p_pms_km": number,"p_shop": string,"p_work": Database["public"]['Enums']["maintenance_work"] }; Returns: undefined
                           },
"maintenance_set_state":
{ Args: { "p_id": string,"p_state": string }; Returns: undefined
                           },
"maternity_leave_covers":
{ Args: { "p_date": string,"p_employee": string }; Returns: boolean
                           },
"maternity_periods_between":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "employee_id": string,"ends_on": string,"starts_on": string
            }[]
                           },
"minimum_wage_on":
{ Args: { "p_date": string }; Returns: number
                           },
"minimum_wage_user":
{ Args: { "p_id": string,"p_start": string }; Returns: string
                           },
"month_day":
{ Args: { "d": string }; Returns: string
                           },
"my_account":
{ Args: Record<PropertyKey, never>; Returns: {
              "archived": boolean,"display_name": string,"email": string,"is_super_admin": boolean,"role_name": string,"user_id": string
            }[]
                           },
"my_permissions":
{ Args: Record<PropertyKey, never>; Returns: {
              "action": Database["public"]['Enums']["app_action"],"module": Database["public"]['Enums']["app_module"]
            }[]
                           },
"name_new_key":
{ Args: { "p_challenge_id": string,"p_credential_id": string,"p_factor_id": string,"p_secret": string }; Returns: undefined
                           },
"next_department_colour":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"next_employee_no":
{ Args: { "p_hire": string }; Returns: string
                           },
"own_employee_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"password_try":
{ Args: { "p_email": string }; Returns: {
              "user_id": string,"wait_minutes": number
            }[]
                           },
"pay_day_off_reason":
{ Args: { "d": string }; Returns: string
                           },
"pay_thirteenth_month":
{ Args: { "p_paid_by": string,"p_payments": Json,"p_year": number }; Returns: number
                           },
"payslip_signatories":
{ Args: Record<PropertyKey, never>; Returns: {
              "display_name": string,"role_name": string
            }[]
                           },
"period_label":
{ Args: { "p_end": string,"p_start": string }; Returns: string
                           },
"rate_on":
{ Args: { "p_date": string,"p_employee": string }; Returns: number
                           },
"record_terminal_punches":
{ Args: { "p_device_sn": string,"p_punches": Json }; Returns: number
                           },
"set_own_password":
{ Args: { "p_challenge_id"?: string,"p_password": string,"p_secret"?: string }; Returns: undefined
                           },
"sign_in_setup":
{ Args: Record<PropertyKey, never>; Returns: {
              "has_authenticator_code": boolean,"has_password": boolean,"last_sign_in_at": string,"security_keys": number,"sign_in_blocked": boolean,"user_id": string
            }[]
                           },
"sign_in_try":
{ Args: { "p_step": string,"p_user": string }; Returns: number
                           },
"sign_in_try_right":
{ Args: { "p_step": string,"p_user": string }; Returns: undefined
                           },
"start_fresh_tap":
{ Args: { "p_challenge_id": string,"p_factor_id"?: string,"p_purpose": string,"p_secret": string }; Returns: undefined
                           },
"statutory_leave_check":
{ Args: { "p_date": string,"p_employee": string,"p_except": string,"p_status": Database["public"]['Enums']["attendance_status"] }; Returns: {
              "days_left": number,"reason": string
            }[]
                           },
"statutory_leave_open":
{ Args: { "p_employee": string,"p_from": string,"p_to": string }; Returns: {
              "days_left": number,"reason": string,"status": Database["public"]['Enums']["attendance_status"],"work_date": string
            }[]
                           },
"waiting_requests":
{ Args: { "p_cutoff_id": string }; Returns: {
              "employee_id": string,"waiting": number
            }[]
                           },
"withholding_version_user":
{ Args: { "p_id": string,"p_kind": Database["public"]['Enums']["withholding_kind"],"p_start": string }; Returns: string
                           }
          }
          Enums: {
            "app_action": "view"|"create"|"edit"|"delete"|"approve"|"export","app_module": "employees"|"payroll"|"attendance"|"inventory"|"maintenance"|"itinerary"|"documents"|"audit"|"users","attendance_source": "manual"|"import"|"terminal","attendance_status": "present"|"half_day"|"absent"|"leave"|"holiday"|"sick_leave"|"rest_day"|"paternity_leave"|"solo_parent_leave"|"vawc_leave"|"special_leave_women"|"maternity_leave_allocation"|"maternity_leave","checklist_mark": "Done"|"Not done"|"Found a problem"|"Not applicable","civil_status": "single"|"married"|"widowed"|"legally_separated"|"annulled","contribution_kind": "sss"|"philhealth"|"pagibig","cutoff_half": "first"|"month_end","cutoff_status": "open"|"in_review"|"approved"|"locked","employee_status": "active"|"on_leave"|"separated","employment_type": "regular"|"contractual"|"project_based","equipment_category": "Passenger car"|"Motorcycle"|"Utility vehicle"|"Computer"|"Printer"|"Air conditioner"|"Generator set"|"Welding machine","fuel_type": "Gasoline"|"Diesel","holiday_kind": "regular"|"special_non_working"|"special_working","inventory_count_state": "applied"|"waiting"|"refused","inventory_movement_kind": "Receipt"|"Release"|"Adjustment"|"Return to supplier"|"Write-off"|"Return from job","inventory_proof_kind": "Sales invoice"|"Official receipt"|"Other receipt","inventory_stockroom": "Office"|"Materials","leave_kind": "annual"|"sick","maintenance_work": "Repair"|"Scheduled maintenance","overtime_status": "pending"|"approved"|"rejected","pay_basis": "fixed"|"daily","remittance_agency": "sss"|"philhealth"|"pagibig"|"bir","report_kind": "sss"|"philhealth"|"pagibig"|"bir_1601c"|"thirteenth_month"|"bir_2316"|"alphalist"|"annex_f"|"payslips"|"payslip"|"register"|"register_csv"|"payout"|"employee_record","separation_reason": "resigned"|"end_of_contract"|"dismissed"|"awol"|"laid_off"|"retired"|"deceased","sex": "female"|"male","withholding_kind": "semi_monthly"|"annual"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "app_action": ["view", "create", "edit", "delete", "approve", "export"],"app_module": ["employees", "payroll", "attendance", "inventory", "maintenance", "itinerary", "documents", "audit", "users"],"attendance_source": ["manual", "import", "terminal"],"attendance_status": ["present", "half_day", "absent", "leave", "holiday", "sick_leave", "rest_day", "paternity_leave", "solo_parent_leave", "vawc_leave", "special_leave_women", "maternity_leave_allocation", "maternity_leave"],"checklist_mark": ["Done", "Not done", "Found a problem", "Not applicable"],"civil_status": ["single", "married", "widowed", "legally_separated", "annulled"],"contribution_kind": ["sss", "philhealth", "pagibig"],"cutoff_half": ["first", "month_end"],"cutoff_status": ["open", "in_review", "approved", "locked"],"employee_status": ["active", "on_leave", "separated"],"employment_type": ["regular", "contractual", "project_based"],"equipment_category": ["Passenger car", "Motorcycle", "Utility vehicle", "Computer", "Printer", "Air conditioner", "Generator set", "Welding machine"],"fuel_type": ["Gasoline", "Diesel"],"holiday_kind": ["regular", "special_non_working", "special_working"],"inventory_count_state": ["applied", "waiting", "refused"],"inventory_movement_kind": ["Receipt", "Release", "Adjustment", "Return to supplier", "Write-off", "Return from job"],"inventory_proof_kind": ["Sales invoice", "Official receipt", "Other receipt"],"inventory_stockroom": ["Office", "Materials"],"leave_kind": ["annual", "sick"],"maintenance_work": ["Repair", "Scheduled maintenance"],"overtime_status": ["pending", "approved", "rejected"],"pay_basis": ["fixed", "daily"],"remittance_agency": ["sss", "philhealth", "pagibig", "bir"],"report_kind": ["sss", "philhealth", "pagibig", "bir_1601c", "thirteenth_month", "bir_2316", "alphalist", "annex_f", "payslips", "payslip", "register", "register_csv", "payout", "employee_record"],"separation_reason": ["resigned", "end_of_contract", "dismissed", "awol", "laid_off", "retired", "deceased"],"sex": ["female", "male"],"withholding_kind": ["semi_monthly", "annual"]
          }
        }
} as const
