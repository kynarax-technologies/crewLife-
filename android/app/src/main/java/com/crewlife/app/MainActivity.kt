package com.crewlife.app

import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsCallback
import androidx.browser.customtabs.CustomTabsClient
import androidx.browser.customtabs.CustomTabsServiceConnection
import androidx.browser.customtabs.CustomTabsSession
import androidx.browser.trusted.TrustedWebActivityIntentBuilder
import androidx.core.content.ContextCompat

/**
 * Launches the live CrewLife SaaS web app inside a Chrome-backed Trusted Web Activity.
 * This preserves all CrewLife features, design, Supabase/PostgreSQL data, voice notes,
 * and full Firebase Auth (including Google Sign-In, which blocks embedded WebViews).
 */
class MainActivity : AppCompatActivity() {

    private var connection: CustomTabsServiceConnection? = null
    private var launched = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val targetUri = resolveLaunchUri(intent)
        val provider = CustomTabsClient.getPackageName(
            this,
            listOf("com.android.chrome", "com.chrome.beta", "com.chrome.dev"),
            false,
        )

        if (provider != null) {
            val conn = object : CustomTabsServiceConnection() {
                override fun onCustomTabsServiceConnected(
                    name: ComponentName,
                    client: CustomTabsClient,
                ) {
                    if (launched || isFinishing) return
                    launched = true
                    client.warmup(0L)
                    val session: CustomTabsSession? = client.newSession(CustomTabsCallback())
                    launchTwa(targetUri, session)
                }

                override fun onServiceDisconnected(name: ComponentName) {
                    // Nothing to clean up.
                }
            }
            connection = conn
            val bound = CustomTabsClient.bindCustomTabsService(this, provider, conn)
            if (!bound) {
                launched = true
                openInDefaultBrowser(targetUri)
            }
        } else {
            launched = true
            openInDefaultBrowser(targetUri)
        }
    }

    private fun resolveLaunchUri(incoming: Intent?): Uri {
        val defaultUri = Uri.parse(BuildConfig.CREWLIFE_URL)
        val data = incoming?.data ?: return defaultUri
        val allowedHost = defaultUri.host ?: return defaultUri
        return if (data.scheme == "https" && data.host.equals(allowedHost, ignoreCase = true)) {
            data
        } else {
            defaultUri
        }
    }

    private fun launchTwa(uri: Uri, session: CustomTabsSession?) {
        val midnight = ContextCompat.getColor(this, R.color.cl_midnight)
        val colors = CustomTabColorSchemeParams.Builder()
            .setToolbarColor(midnight)
            .setNavigationBarColor(midnight)
            .setNavigationBarDividerColor(midnight)
            .build()

        val builder = TrustedWebActivityIntentBuilder(uri)
            .setDefaultColorSchemeParams(colors)

        try {
            if (session != null) {
                builder.build(session).launchTrustedWebActivity(this)
            } else {
                openInDefaultBrowser(uri)
            }
        } catch (_: Exception) {
            openInDefaultBrowser(uri)
        } finally {
            finish()
        }
    }

    private fun openInDefaultBrowser(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: ActivityNotFoundException) {
            // No browser available on device.
        } finally {
            finish()
        }
    }

    override fun onDestroy() {
        connection?.let {
            try {
                unbindService(it)
            } catch (_: IllegalArgumentException) {
                // Already unbound.
            }
        }
        connection = null
        super.onDestroy()
    }
}
