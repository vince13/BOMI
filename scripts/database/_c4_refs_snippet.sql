
  IF TG_TABLE_NAME = 'construction_boq_versions' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('project', NEW.project_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.supersedes_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.version_number
      INTO reference_scope_type, reference_scope_id, reference_project, reference_version
      FROM bomi.construction_reference('boq_version', NEW.supersedes_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
         OR reference_project IS DISTINCT FROM NEW.project_id
         OR reference_version >= NEW.version_number
      THEN
        RAISE EXCEPTION 'a boq revision must follow an earlier version of the same project' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_boq_lines' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.construction_reference('boq_version', NEW.boq_version_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the boq version is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.wbs_node_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.project_id
      INTO reference_scope_type, reference_scope_id, reference_project
      FROM bomi.construction_reference('wbs_node', NEW.wbs_node_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the wbs node is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
    IF NEW.activity_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.activity_id
      INTO reference_scope_type, reference_scope_id, reference_activity
      FROM bomi.construction_reference('activity', NEW.activity_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
         OR reference_activity IS DISTINCT FROM NEW.activity_id
      THEN
        RAISE EXCEPTION 'the activity is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_rate_buildups' THEN
    IF NEW.boq_line_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM bomi.construction_reference('boq_line', NEW.boq_line_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the boq line is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_rate_line_items' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.construction_reference('rate_buildup', NEW.buildup_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the rate buildup is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_estimates' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('project', NEW.project_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.boq_version_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.project_id
      INTO reference_scope_type, reference_scope_id, reference_project
      FROM bomi.construction_reference('boq_version', NEW.boq_version_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
         OR reference_project IS DISTINCT FROM NEW.project_id
      THEN
        RAISE EXCEPTION 'the boq version is not of this project' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_estimate_lines' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.construction_reference('estimate', NEW.estimate_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the estimate is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_project_budgets' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('project', NEW.project_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.supersedes_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.version_number
      INTO reference_scope_type, reference_scope_id, reference_project, reference_version
      FROM bomi.construction_reference('project_budget', NEW.supersedes_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
         OR reference_project IS DISTINCT FROM NEW.project_id
         OR reference_version >= NEW.version_number
      THEN
        RAISE EXCEPTION 'a budget revision must follow an earlier version of the same project' USING ERRCODE = '23514';
      END IF;
    END IF;
    IF NEW.finance_budget_id IS NOT NULL THEN
      SELECT budget.scope_type, budget.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM public.finance_budgets AS budget
      WHERE budget.tenant_id = bomi.current_tenant_id() AND budget.id = NEW.finance_budget_id;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the finance budget is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_project_budget_lines' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.construction_reference('project_budget', NEW.project_budget_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the project budget is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.boq_line_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM bomi.construction_reference('boq_line', NEW.boq_line_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the boq line is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;