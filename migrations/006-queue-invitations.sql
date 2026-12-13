CREATE TABLE IF NOT EXISTS queue_invitations (
  email text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('viewer','editor')),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days'
);

CREATE OR REPLACE FUNCTION queue_manage_member(
  issuer text, subject text, verified_email text, operation text,
  target text, desired_role text
) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  actor uuid;
  recipient uuid;
  invitation_role text;
BEGIN
  PERFORM 1 FROM queue_groups WHERE id = 'shared' FOR UPDATE;
  SELECT id INTO actor FROM queue_accounts
    WHERE identity_issuer = issuer AND identity_subject = subject;

  IF operation = 'join' THEN
    IF EXISTS (SELECT 1 FROM queue_memberships WHERE group_id='shared' AND account_id=actor) THEN
      RETURN 'Already a member.';
    END IF;
    DELETE FROM queue_invitations WHERE email=verified_email AND expires_at>now()
      RETURNING role INTO invitation_role;
    IF NOT FOUND THEN RETURN 'Ask your Admin for a new invitation.'; END IF;
    INSERT INTO queue_accounts(identity_issuer,identity_subject,display_name)
      VALUES(issuer,subject,target)
      ON CONFLICT(identity_issuer,identity_subject) DO UPDATE SET display_name=EXCLUDED.display_name
      RETURNING id INTO recipient;
    INSERT INTO queue_memberships(group_id,account_id,role) VALUES ('shared',recipient,invitation_role);
    RETURN 'ok';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM queue_memberships WHERE group_id='shared'
    AND account_id=actor AND role='admin') THEN RETURN 'Admin access required.'; END IF;
  IF operation='invite' THEN
    IF target=verified_email OR EXISTS (
      SELECT 1 FROM queue_memberships m JOIN queue_accounts a ON a.id=m.account_id
      JOIN neon_auth."user" u ON u.id::text=a.identity_subject
      WHERE m.group_id='shared' AND a.identity_issuer=issuer AND lower(u.email)=target
    ) THEN RETURN 'Already a member.'; END IF;
    INSERT INTO queue_invitations(email,role) VALUES(target,desired_role)
      ON CONFLICT(email) DO UPDATE SET role=EXCLUDED.role,expires_at=EXCLUDED.expires_at;
  ELSIF operation='cancel' THEN
    DELETE FROM queue_invitations WHERE email=target;
  ELSE
    SELECT account_id INTO recipient FROM queue_memberships
      WHERE group_id='shared' AND account_id::text=target AND role<>'admin';
    IF NOT FOUND THEN RETURN 'Choose an existing Editor or Read-Only member.'; END IF;
    IF operation='transfer' THEN
      UPDATE queue_memberships SET role='editor' WHERE group_id='shared' AND account_id=actor;
      UPDATE queue_memberships SET role='admin' WHERE group_id='shared' AND account_id=recipient;
    ELSIF operation='revoke' THEN
      DELETE FROM queue_memberships WHERE group_id='shared' AND account_id=recipient;
    ELSIF operation='change' AND desired_role IN ('viewer','editor') THEN
      UPDATE queue_memberships SET role=desired_role WHERE group_id='shared' AND account_id=recipient;
    ELSE RETURN 'Invalid action.'; END IF;
  END IF;
  RETURN 'ok';
END;
$$;
REVOKE EXECUTE ON FUNCTION queue_manage_member(text,text,text,text,text,text) FROM PUBLIC;