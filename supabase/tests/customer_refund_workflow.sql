BEGIN;

DO $test$
DECLARE
  v_customer_id uuid := gen_random_uuid();
  v_other_customer_id uuid := gen_random_uuid();
  v_admin_id uuid := gen_random_uuid();
  v_return_order_id uuid := gen_random_uuid();
  v_expired_order_id uuid := gen_random_uuid();
  v_cancel_order_id uuid := gen_random_uuid();
  v_refund_id uuid;
  v_cancel_refund_id uuid;
  v_amount bigint;
  v_status text;
  v_payment_reference text;
BEGIN
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

  INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
  VALUES
    (v_customer_id, 'authenticated', 'authenticated', 'refund-customer-' || v_customer_id::text || '@example.test', '', now(), '{}'::jsonb, '{}'::jsonb),
    (v_other_customer_id, 'authenticated', 'authenticated', 'refund-other-' || v_other_customer_id::text || '@example.test', '', now(), '{}'::jsonb, '{}'::jsonb),
    (v_admin_id, 'authenticated', 'authenticated', 'refund-admin-' || v_admin_id::text || '@example.test', '', now(), '{}'::jsonb, '{}'::jsonb);

  UPDATE public.profiles
  SET is_admin = true, admin_role = 'staff', is_active = true
  WHERE id = v_admin_id;

  INSERT INTO public.orders (
    id, order_number, user_id, customer_name, customer_email, customer_phone, shipping_address,
    status, fulfillment_status, payment_method, subtotal, discount, shipping, total, amount, currency,
    razorpay_payment_id, delivered_at
  )
  VALUES
    (
      v_return_order_id, 'RF-RETURN-' || left(v_return_order_id::text, 8), v_customer_id,
      'Refund Customer', 'refund-customer@example.test', '9000000000', '{}'::jsonb,
      'paid', 'delivered', 'razorpay', 100, 0, 0, 100, 100, 'INR', 'pay_' || left(v_return_order_id::text, 14), now() - interval '2 days'
    ),
    (
      v_expired_order_id, 'RF-EXPIRED-' || left(v_expired_order_id::text, 8), v_customer_id,
      'Refund Customer', 'refund-customer@example.test', '9000000000', '{}'::jsonb,
      'paid', 'delivered', 'razorpay', 100, 0, 0, 100, 100, 'INR', 'pay_' || left(v_expired_order_id::text, 14), now() - interval '8 days'
    ),
    (
      v_cancel_order_id, 'RF-CANCEL-' || left(v_cancel_order_id::text, 8), v_customer_id,
      'Refund Customer', 'refund-customer@example.test', '9000000000', '{}'::jsonb,
      'paid', 'processing', 'razorpay', 100, 0, 0, 100, 100, 'INR', 'pay_' || left(v_cancel_order_id::text, 14), NULL
    );

  INSERT INTO public.payments (order_id, amount, status)
  VALUES (v_return_order_id, 100, 'paid'), (v_cancel_order_id, 100, 'paid');

  v_refund_id := public.request_customer_order_refund(
    v_return_order_id,
    v_customer_id,
    'The item arrived damaged'
  );
  SELECT r.amount_paise INTO v_amount
  FROM public.refunds AS r
  WHERE r.id = v_refund_id;
  IF v_amount <> 10000 THEN
    RAISE EXCEPTION 'Customer request did not reserve the remaining order amount: %', v_amount;
  END IF;

  BEGIN
    PERFORM public.request_customer_order_refund(v_return_order_id, v_customer_id, 'Second request');
    RAISE EXCEPTION 'A duplicate active request was accepted';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'A duplicate active request was accepted'
      OR SQLERRM NOT LIKE '%active refund request already exists%' THEN
      RAISE;
    END IF;
  END;

  BEGIN
    PERFORM public.request_customer_order_refund(v_return_order_id, v_other_customer_id, 'Wrong customer');
    RAISE EXCEPTION 'A different customer accessed this order';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'A different customer accessed this order'
      OR SQLERRM NOT LIKE '%Order not found%' THEN
      RAISE;
    END IF;
  END;

  BEGIN
    PERFORM public.request_customer_order_refund(v_expired_order_id, v_customer_id, 'Late request');
    RAISE EXCEPTION 'An expired return request was accepted';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'An expired return request was accepted'
      OR SQLERRM NOT LIKE '%7-day return window%' THEN
      RAISE;
    END IF;
  END;

  UPDATE public.refunds
  SET status = 'approved'
  WHERE id = v_refund_id;
  PERFORM public.complete_refund_without_credit_note(v_refund_id, 'BANK-UTR-123456', v_admin_id);

  SELECT r.status, r.payment_reference
  INTO v_status, v_payment_reference
  FROM public.refunds AS r
  WHERE r.id = v_refund_id;
  IF v_status <> 'refunded' OR v_payment_reference <> 'BANK-UTR-123456' THEN
    RAISE EXCEPTION 'Manual refund confirmation was not recorded correctly.';
  END IF;
  IF (SELECT o.fulfillment_status FROM public.orders AS o WHERE o.id = v_return_order_id) <> 'refunded' THEN
    RAISE EXCEPTION 'A fully refunded order was not marked refunded.';
  END IF;
  IF (SELECT p.status FROM public.payments AS p WHERE p.order_id = v_return_order_id) <> 'refunded' THEN
    RAISE EXCEPTION 'The payment record was not marked refunded.';
  END IF;

  SELECT c.refund_id INTO v_cancel_refund_id
  FROM public.cancel_order_and_request_refund(v_cancel_order_id, v_customer_id) AS c;
  IF v_cancel_refund_id IS NULL THEN
    RAISE EXCEPTION 'A paid online cancellation did not create an approved refund.';
  END IF;
  IF (SELECT o.fulfillment_status FROM public.orders AS o WHERE o.id = v_cancel_order_id) <> 'cancelled' THEN
    RAISE EXCEPTION 'The paid order was not cancelled.';
  END IF;
  IF (SELECT r.status FROM public.refunds AS r WHERE r.id = v_cancel_refund_id) <> 'approved' THEN
    RAISE EXCEPTION 'A paid cancellation refund was not approved for manual processing.';
  END IF;
  IF (SELECT p.status FROM public.payments AS p WHERE p.order_id = v_cancel_order_id) <> 'paid' THEN
    RAISE EXCEPTION 'A payment was marked refunded before manual payout confirmation.';
  END IF;
END;
$test$;

ROLLBACK;
