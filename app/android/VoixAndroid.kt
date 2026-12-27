package __PACKAGE__

import android.content.Context
import android.speech.tts.TextToSpeech
import android.webkit.JavascriptInterface
import java.util.Locale

/**
 * Voix du jeu sur Android : la WebView n'a pas de synthèse vocale, on passe donc
 * par celle du téléphone (TextToSpeech). Exposée à la page sous le nom « VoixAndroid ».
 */
class VoixAndroid(context: Context) : TextToSpeech.OnInitListener {
    private val tts = TextToSpeech(context.applicationContext, this)
    @Volatile private var pret = false

    override fun onInit(status: Int) {
        if (status != TextToSpeech.SUCCESS) return
        var r = tts.setLanguage(Locale.FRANCE)
        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) r = tts.setLanguage(Locale.FRENCH)
        pret = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED
        tts.setSpeechRate(1.05f)
    }

    @JavascriptInterface fun pret(): Boolean = pret

    /** couper = true : la phrase en cours est remplacée ; sinon elle attend son tour. */
    @JavascriptInterface fun dire(texte: String, couper: Boolean) {
        if (!pret) return
        tts.speak(texte, if (couper) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, null, "dmm-" + System.nanoTime())
    }

    @JavascriptInterface fun taire() { tts.stop() }
}
