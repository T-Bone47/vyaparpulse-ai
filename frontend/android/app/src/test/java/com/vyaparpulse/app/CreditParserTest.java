package com.vyaparpulse.app;

import static org.junit.Assert.*;
import com.vyaparpulse.app.CreditParser.Credit;
import org.junit.Test;

public class CreditParserTest {
    private static final String REF = "001234567890";
    private static final String ALERT = "INR 550 credited via UPI Ref No. " + REF;
    private static final long NOW = 1700000000000L;

    @Test public void extractsTransferAmountInsteadOfBalance() {
        Credit c = CreditParser.parse("HDFC SMS",
            "Rs. 1,20,345.07 credited to your A/c XX20 via UPI. Ref No: 0012 3456 7890. Avl Bal INR 4,50,000.", NOW);
        assertEquals(REF, c.reference);
        assertEquals(12034507, c.paise);
        assertEquals(NOW, c.time);
        assertEquals("HDFC SMS", c.source);
    }

    @Test public void handlesPaymentAlertsAndPreservesLeadingZeros() {
        String[] messages = {
            "You received ₹550.00 from Arun via UPI. UTR: 0012-3456-7890",
            "Payment received Rs 550.0 via UPI transaction ID: " + REF,
            "Your a/c XXX credited by INR550. UPI Ref.No." + REF,
            "UPI payment received\n₹ 550\nRRN " + REF
        };
        for (String body : messages) {
            Credit c = CreditParser.parse("PhonePe", body, NOW);
            assertNotNull(body, c);
            assertEquals(REF, c.reference);
            assertEquals(55000, c.paise);
        }
    }

    @Test public void untrustedSourcesAndOrdinaryNumbersRejected() {
        assertNull(CreditParser.appSource("com.phonepe.app.fake"));
        assertNull(CreditParser.appSource("com.whatsapp"));
        assertFalse(CreditParser.isSms("com.google.android.apps.messaging.fake"));
        assertTrue(CreditParser.isSms("com.google.android.apps.messaging"));
        assertNull(CreditParser.parse(null, ALERT, NOW));
        for (String title : new String[]{"+91 9812345678", "9812345678", "SBI", "VK-SBIUPI-P",
            "VM-HDFCBK-T 9812345678", "FK-HDFCBK-COPY", "AD-UNKNOWN"}) {
            assertNull(title, CreditParser.bankSender(title));
        }
    }

    @Test public void acceptsOnlyKnownBankHeaderPatternsAndProviderPackages() {
        assertEquals("SBI", CreditParser.bankSender("AD-SBIUPI-T"));
        assertEquals("HDFC", CreditParser.bankSender("HDFCBK"));
        assertEquals("ICICI", CreditParser.bankSender("AX-ICICIB-S"));
        assertEquals("Axis", CreditParser.bankSender("JM-AXISBK"));
        assertEquals("Kotak", CreditParser.bankSender("VM-KOTAKB"));
        assertEquals("Google Pay", CreditParser.appSource("com.google.android.apps.nbu.paisa.merchant"));
        assertEquals("PhonePe", CreditParser.appSource("com.phonepe.app.business"));
        assertEquals("Paytm", CreditParser.appSource("net.one97.paytm"));
    }

    @Test public void incompleteOrAmbiguousDetailsRejected() {
        for (String body : new String[] {
            "₹550 received via UPI", "INR 550 received via UPI from " + REF,
            "₹550 credited. Ref " + REF, "₹550 received via UPI. UTR 12345678",
            ALERT + "0", ALERT + "X", ALERT + " 000", ALERT + " RRN 999999999999",
            "₹550 credited via UPI Ref XX1234567890", "₹550 received via UPI. UTR 000000000000",
            "₹0 received via UPI. UTR " + REF, "₹12.555 received via UPI. UTR " + REF, "₹5 000 received via UPI UTR " + REF,
            "₹1,2,345 credited. UTR " + REF, "₹550.10 and " + ALERT,
            "₹5555555555555555555555555 credited. UTR " + REF,
            "Credited via UPI Ref " + REF + " Balance INR 550"
        }) assertNull(body, CreditParser.parse("SBI", body, NOW));
    }

    @Test public void outgoingOrUnsettledPaymentsRejected() {
        for (String body : new String[]{
            "INR 550 debited UPI Ref " + REF + " and credited to Arun",
            "₹550 will be credited UPI Ref " + REF, "Collect request received ₹550 UTR " + REF,
            "₹550 not received via UPI UTR " + REF, ALERT + " reversed", ALERT + " pending",
            "Refund received INR 550 UTR " + REF, "Received OTP for " + ALERT
        }) assertNull(body, CreditParser.parse("SBI", body, NOW));
    }

    @Test public void deduplicationDoesNotRefreshExpiry() {
        CreditWindow window = new CreditWindow();
        window.add(CreditParser.parse("SBI", ALERT, NOW), NOW);
        window.add(CreditParser.parse("PhonePe", "Received ₹550 via UPI UTR 0012 3456 7890", NOW + 2000), NOW + 2000);
        assertEquals(1, window.snapshot(NOW + 2000).size());
        assertEquals("SBI", window.snapshot(NOW + 2000).get(0).source);
        assertTrue(window.snapshot(NOW + CreditWindow.TTL).isEmpty());
        window.add(CreditParser.parse("SBI", ALERT, NOW), NOW + CreditWindow.TTL);
        window.add(CreditParser.parse("SBI", ALERT, NOW + 1000), NOW);
        assertTrue(window.snapshot(NOW).isEmpty());
    }

    @Test public void conflictingAmountsFailClosed() {
        CreditWindow window = new CreditWindow();
        window.add(CreditParser.parse("SBI", ALERT, NOW), NOW);
        window.add(CreditParser.parse("PhonePe", "Received ₹551 via UPI UTR " + REF, NOW), NOW);
        window.add(CreditParser.parse("SBI", ALERT, NOW), NOW);
        assertTrue(window.snapshot(NOW).isEmpty());
    }

    @Test public void rejectsNonSettledAndReversedAlerts() {
        for (String state : new String[]{"unsuccessful", "on hold", "expired", "awaiting approval", "disputed", "could not be processed", "rejected", "chargeback"}) {
            assertNull(state, CreditParser.parse("SBI", ALERT + " " + state, NOW));
        }
    }

    @Test public void paymentRequestWarningsAvoidReceiptsAndCompletedRequests() {
        for (String body : new String[]{"Payment request from Ana","You have a collect request",
                "Ravi has requested ₹500", "Approve the UPI mandate", "UPI request to pay Rs 400"}) {
            assertTrue(body, RequestWarning.isRequest(body));
        }
        for (String body : new String[]{ALERT, "Collect request expired", "You declined a payment request",
                "Payment request completed", "OTP for login", "₹10 received", "Your payment request was accepted",
                "You requested ₹200 from Ravi"}) {
            assertFalse(body, RequestWarning.isRequest(body));
        }
    }

    @Test public void uncertainCreditsAndOtherNetworksStayPending() {
        for(String state : new String[]{"has not been credited","not yet been received","Not successfully credited",
                "will be credited","may be credited","never received","yet to be credited","not\n credited",
                "no credit received","hasn’t been credited","received in error","credited back","credited subject to approval",
                "is being credited","received an OTP","credited status unknown","not credited yet","credit delayed",
                "credit not received","credited in progress","credited if approved","credited on hold"}) {
            assertNull(state, CreditParser.parse("SBI","INR 550 "+state+" via UPI Ref "+REF,NOW));
        }
        for(String rail:new String[]{"NEFT","N.E.F.T.","IMPs","RTGS","NACH","card payment","NEFT / UPI"}) {
            assertNull(rail,CreditParser.parse("HDFC","INR 550 credited via "+rail+" UTR "+REF,NOW));
            assertNull(rail,CreditParser.parse("HDFC",ALERT+" "+rail,NOW));
        }
        assertNull(CreditParser.parse("ICICI","INR 550 received UTR "+REF,NOW));
    }

    @Test public void supportedBankExamplesPreserveExactMoneyAndReference() {
        String[][] cases={
            {"AD-SBIUPI-T","SBI","Your account XX34 credited by Rs.550.25 via UPI. Ref No. "+REF},
            {"VM-HDFCBK-S","HDFC","INR 550.25 credited to A/c **52. UPI Ref: "+REF+". Avl Bal Rs 2000"},
            {"AX-ICICIB","ICICI","A/c XX00 credited Rs 550.25 via UPI/"+REF+"/merchant"},
            {"JM-AXISBK","Axis","Received INR550.25 via UPI. RRN "+REF},
            {"VK-KOTAKB-T","Kotak","UPI credit received ₹ 550.25. UPI transaction ID: "+REF}
        };
        for(String[] example:cases){
            String bank=CreditParser.bankSender(example[0]);
            assertEquals(example[1],bank);
            Credit parsed=CreditParser.parse(bank,example[2],NOW);
            assertNotNull(bank,parsed);
            assertEquals(55025,parsed.paise);
            assertEquals(REF,parsed.reference);
        }
    }

    @Test public void smsNeedsMatchingSenderAddressAndHeader() {
        for(String address:new String[]{null,"","tel:+919999999999","tel:9876543210","HDFCBK",
                "content://contacts/2","sms:AX-AXISBK","tel:AD-HDFCBN-T","tel:AD-HDFCBK-P","tel:AD-HDFCBK-T;ext=99"})
            assertNull(address,CreditParser.smsOrigin("AD-HDFCBK-T","HDFCBK",address));
        assertNull(CreditParser.smsOrigin("9999999999","HDFCBK","tel:HDFCBK"));
        assertNull(CreditParser.smsOrigin("HDFCBK","AD-SBIUPI-T","tel:HDFCBK"));
        assertEquals("HDFC SMS",CreditParser.smsOrigin("AD-HDFCBK-T","HDFCBK","tel:AD-HDFCBK-T"));
        assertEquals("Axis SMS",CreditParser.smsOrigin("AXISBK","AD-AXISBK","sms:AXISBK"));
    }

    @Test public void reversalVetoesAnEarlierCreditAndItsReposts() {
        CreditWindow window=new CreditWindow();
        window.observe("SBI", ALERT, NOW, NOW);
        assertEquals(1, window.snapshot(NOW).size());
        window.observe("SBI", ALERT + " reversed", NOW+1, NOW+1);
        window.observe("SBI", ALERT, NOW+2, NOW+2);
        assertTrue(window.snapshot(NOW+3).isEmpty());
        window.observe("SBI",ALERT,NOW+CreditWindow.TTL+4,NOW+CreditWindow.TTL+4);
        assertEquals(1,window.snapshot(NOW+CreditWindow.TTL+4).size());
    }

    @Test public void rejectRecipientUpdatesAndUpiHandleAlone() {
        assertNull(CreditParser.parse("SBI", "Received INR 550 from store@upi UTR " + REF, NOW));
        for (String phrase : new String[]{"credited to the beneficiary", "credited to payee",
                "received by recipient", "credited to your recipient", "no deposit received"}) {
            assertNull(phrase, CreditParser.parse("SBI", "INR 550 " + phrase + " UPI Ref " + REF, NOW));
        }
    }

    @Test public void reversalStillVetoesRepostWhenFirstAlertExpires() {
        CreditWindow window = new CreditWindow();
        window.observe("SBI", ALERT, NOW, NOW);
        window.observe("SBI", ALERT + " reversed", NOW + 10000, NOW + 10000);
        long later = NOW + CreditWindow.TTL;
        window.observe("SBI", ALERT, later, later);
        assertTrue(window.snapshot(later).isEmpty());
    }
}
