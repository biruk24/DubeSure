package et.dubesure.dubebook;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;

@RestController
@RequestMapping("/api/auth")
class AuthController {
    private final ShopAccountRepository accounts;
    private final PasswordEncoder passwordEncoder;

    AuthController(ShopAccountRepository accounts, PasswordEncoder passwordEncoder) {
        this.accounts = accounts;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping("/csrf")
    CsrfView csrf(CsrfToken csrfToken) {
        return new CsrfView(csrfToken.getToken());
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    ShopAccountView register(@Valid @RequestBody RegisterShopRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (accounts.existsByEmailIgnoreCase(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists");
        }

        ShopAccount account = new ShopAccount(
                request.shopName().trim(),
                request.ownerName().trim(),
                email,
                request.phone().trim(),
                passwordEncoder.encode(request.password())
        );
        return ShopAccountView.from(accounts.save(account));
    }

    @GetMapping("/me")
    ShopAccountView me(@AuthenticationPrincipal ShopAccount account) {
        return ShopAccountView.from(account);
    }
}
